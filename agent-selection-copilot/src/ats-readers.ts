import { AtsReaderError } from "./ats-reader-error.js";
import type { AtsMcpClient } from "./ats-mcp-client.js";
import type {
  ApplicationDetail,
  ApplicationListPage,
  JobDetail,
  McpApplicationListPage,
} from "./ats-types.js";
import { normalizeApplicationListPage } from "./ats-types.js";

export type { ApplicationListPage } from "./ats-types.js";

export type AtsSelectionReaders = {
  listTools(delegatedRecruiterId: string): Promise<string[]>;
  listApplications(input: {
    jobId: string;
    delegatedRecruiterId: string;
    limit?: number;
    cursor?: string;
  }): Promise<ApplicationListPage>;
  getApplication(input: {
    applicationId: string;
    delegatedRecruiterId: string;
  }): Promise<ApplicationDetail>;
  getJob(input: {
    jobId: string;
    delegatedRecruiterId: string;
  }): Promise<JobDetail>;
};

export type CreateAtsSelectionReadersInput = {
  client: AtsMcpClient;
};

export function createAtsSelectionReaders(
  input: CreateAtsSelectionReadersInput,
): AtsSelectionReaders {
  const { client } = input;
  return {
    listTools(delegatedRecruiterId) {
      return client.listTools({ delegatedRecruiterId });
    },

    async listApplications({ jobId, delegatedRecruiterId, limit, cursor }) {
      const result = await client.callTool<McpApplicationListPage>({
        name: "listApplications",
        arguments: {
          jobId,
          ...(limit !== undefined ? { limit } : {}),
          ...(cursor !== undefined ? { cursor } : {}),
        },
        delegatedRecruiterId,
      });
      if (!result.ok) {
        throw new AtsReaderError("listApplications", result.code);
      }
      return normalizeApplicationListPage(result.value);
    },

    async getApplication({ applicationId, delegatedRecruiterId }) {
      const result = await client.callTool<ApplicationDetail>({
        name: "getApplication",
        arguments: { applicationId },
        delegatedRecruiterId,
      });
      if (!result.ok) {
        throw new AtsReaderError("getApplication", result.code);
      }
      return result.value;
    },

    async getJob({ jobId, delegatedRecruiterId }) {
      const result = await client.callTool<JobDetail>({
        name: "getJob",
        arguments: { jobId },
        delegatedRecruiterId,
      });
      if (!result.ok) {
        throw new AtsReaderError("getJob", result.code);
      }
      return result.value;
    },
  };
}
