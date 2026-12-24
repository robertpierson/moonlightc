import { latestClaudeModels } from "@/lib/claude-models";

export async function GET() {
  return Response.json({ models: await latestClaudeModels() });
}
