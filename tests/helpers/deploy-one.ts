import type { BulkDeployReport, DeployTarget } from "@maestro/core";

type Post = (path: string, body: unknown) => Response | Promise<Response>;

export async function deployOne(
  { post }: { post: Post },
  input: { name: string; target: DeployTarget; confirmedCopyReceipt?: string },
) {
  const { name, target, confirmedCopyReceipt } = input;
  const response = await (confirmedCopyReceipt === undefined
    ? post("/api/deploy/bulk", { names: [name], target })
    : post("/api/deploy/again", {
        target,
        held: [{ name, confirmedCopyReceipt }],
      }));
  if (response.status !== 200) {
    throw new Error(`the deploy answered ${response.status}`);
  }
  const body = (await response.json()) as BulkDeployReport;
  return { body, deployed: body.deployed, refused: refusalIn(body) };
}

function refusalIn({ attention, failed }: BulkDeployReport) {
  const [row] = attention;
  if (row !== undefined) {
    const {
      name: _name,
      forceable: _forceable,
      blockingCopies: _blockingCopies,
      ...refusal
    } = row;
    return refusal;
  }
  const [line] = failed;
  if (line === undefined) return null;
  const { names: _names, ...refusal } = line;
  return refusal;
}
