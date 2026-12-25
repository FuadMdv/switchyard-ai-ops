import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import { ErrorCode, McpError, type CallToolResult, type Tool } from "@modelcontextprotocol/sdk/types.js";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import type { JsonSchemaType } from "@modelcontextprotocol/sdk/validation/types.js";
import { z } from "zod";
import { PermanentError, RetryableError } from "@/engine/errors";
import type { Json } from "@/lib/types";

const CALL_TIMEOUT_MS = 20_000;

export type ToolCall = {
  name: string;
  args: { [key: string]: Json };
  /** The tools this workflow may use. Anything else is refused before it reaches the server. */
  allowed: readonly string[];
  /** Sent only to tools that ask for one. */
  idempotencyKey: string;
};

export type ToolGateway = {
  list(): Promise<Tool[]>;
  call(call: ToolCall): Promise<Record<string, unknown>>;
  close(): Promise<void>;
};

const failureSchema = z.object({ code: z.string(), message: z.string(), retryable: z.boolean() });

/** The server explains its own errors as JSON. Anything else, such as a rejected argument, is not worth a retry. */
function readFailure(tool: string, { content }: CallToolResult) {
  const text = content.find((block) => block.type === "text")?.text ?? "";
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return new PermanentError(`${tool}: ${text || "failed without a reason"}`);
  }
  const failure = failureSchema.safeParse(parsed);
  if (!failure.success) return new PermanentError(`${tool}: ${text}`);
  const message = `${tool}: ${failure.data.message}`;
  return failure.data.retryable ? new RetryableError(message) : new PermanentError(message);
}

/** The only way the engine reaches a tool. `connect` opens a new transport, so a dropped connection can be reopened. */
export function createToolGateway(connect: () => Promise<Transport>): ToolGateway {
  const validator = new AjvJsonSchemaValidator();
  let session: Promise<{ client: Client; tools: Map<string, Tool> }> | null = null;

  async function open() {
    const client = new Client({ name: "switchyard", version: "1.0.0" });
    client.onclose = () => (session = null);
    await client.connect(await connect());
    const tools = new Map<string, Tool>();
    let cursor: string | undefined;
    do {
      const page = await client.listTools({ cursor });
      for (const tool of page.tools) tools.set(tool.name, tool);
      cursor = page.nextCursor;
    } while (cursor);
    return { client, tools };
  }

  async function current() {
    session ??= open();
    try {
      return await session;
    } catch (error) {
      session = null;
      throw new RetryableError(`The tool server did not answer: ${error instanceof Error ? error.message : error}`);
    }
  }

  return {
    async list() {
      return [...(await current()).tools.values()];
    },

    async call({ name, args, allowed, idempotencyKey }) {
      if (!allowed.includes(name)) throw new PermanentError(`This workflow may not use ${name}`);
      const { client, tools } = await current();
      const tool = tools.get(name);
      if (!tool) throw new PermanentError(`The tool server has no ${name}`);

      const input = tool.inputSchema.properties?.idempotencyKey ? { ...args, idempotencyKey } : args;
      const checked = validator.getValidator(tool.inputSchema as JsonSchemaType)(input);
      if (!checked.valid) throw new PermanentError(`${name}: wrong input, ${checked.errorMessage}`);

      let result: CallToolResult;
      try {
        result = (await client.callTool({ name, arguments: input }, undefined, { timeout: CALL_TIMEOUT_MS })) as CallToolResult;
      } catch (error) {
        const isLost =
          error instanceof McpError && [ErrorCode.RequestTimeout, ErrorCode.ConnectionClosed].includes(error.code);
        const message = `${name}: ${error instanceof Error ? error.message : error}`;
        throw isLost ? new RetryableError(message) : new PermanentError(message);
      }
      if (result.isError) throw readFailure(name, result);
      if (!result.structuredContent) throw new PermanentError(`${name} returned no data`);
      return result.structuredContent;
    },

    async close() {
      const opened = session;
      session = null;
      if (opened) await (await opened).client.close();
    },
  };
}
