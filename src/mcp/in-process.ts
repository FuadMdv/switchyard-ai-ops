import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CompanyRecords } from "./company-records";
import { createCompanyServer, type CallHooks } from "./company-server";
import { createToolGateway } from "./tool-gateway";

/** Runs the company's MCP server inside this process. The messages are the same as over a network. */
export const connectInProcess = (records: CompanyRecords, hooks?: CallHooks) =>
  createToolGateway(async () => {
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await createCompanyServer(records, hooks).connect(serverSide);
    return clientSide;
  });
