import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

/** What the person is shown. Built by the server from the form, never from the agent's words. */
export type ApprovalRequest = {
  title: string;
  lines: readonly { label: string; value: string }[];
};

/**
 * 'approved' is the only answer that lets a submit through. Anything else, including a
 * thrown error or a value of another shape, is treated as "no".
 */
export type Approval = 'approved' | 'declined' | 'unavailable';

/** The one place a human decision enters. No tool reaches it with an answer. */
export type Approver = (request: ApprovalRequest) => Promise<Approval>;

const toMessage = ({ title, lines }: ApprovalRequest): string =>
  `An AI agent asks to submit "${title}". These values were entered by the agent, not by you:\n` +
  lines.map(({ label, value }) => `- ${label}: ${value}`).join('\n');

/**
 * Asks the person through the MCP client, using form elicitation with one yes/no box. The box
 * starts unticked, so closing the dialog or pressing accept without ticking is a "no".
 * No password or key is requested: sensitive values are listed as "[redacted]".
 */
export const elicitationApprover =
  (server: McpServer, timeoutMs: number): Approver =>
  async (request) => {
    if (!server.server.getClientCapabilities()?.elicitation) {
      return 'unavailable';
    }
    try {
      const result = await server.server.elicitInput(
        {
          mode: 'form',
          message: toMessage(request),
          requestedSchema: {
            type: 'object',
            properties: {
              approve: {
                type: 'boolean',
                title: 'Submit this form',
                description: 'Tick to send exactly these values.',
                default: false,
              },
            },
            required: ['approve'],
          },
        },
        { timeout: timeoutMs },
      );
      return result.action === 'accept' && result.content?.approve === true
        ? 'approved'
        : 'declined';
    } catch {
      // No form support, a timeout, or a client error: no approval was given.
      return 'unavailable';
    }
  };
