import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { officeClock } from "@/lib/clock";
import { claimFiles } from "@/server/seed/claims";
import { policies } from "@/server/seed/policies";
import { createCompanyRecords } from "./company-records";
import { createCompanyServer } from "./company-server";

// The same server as a separate program, for any MCP client: `npm run mcp`.
await createCompanyServer(createCompanyRecords(claimFiles, policies, officeClock())).connect(new StdioServerTransport());
