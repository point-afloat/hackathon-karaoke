import type { GeneratorData } from "./generator";
import { checkStitched, templateBrief, type Stitched, type Stitcher } from "./stitch";

// The brief text of `primary` when it works in time and passes the checks, else the template brief (no model).
// Never throws and never waits longer than `timeoutMs`. A missing `primary` (no Mistral key) is the template brief.
export function withTemplateFallback(
  primary: Stitcher | undefined,
  data: GeneratorData,
  options: { log?: (line: string) => void; timeoutMs?: number } = {},
): Stitcher {
  const log = options.log ?? ((line: string) => console.warn(line));
  const timeoutMs = options.timeoutMs ?? 10_000;
  return async (ingredients): Promise<Stitched> => {
    if (primary) {
      let timer: NodeJS.Timeout | undefined;
      try {
        const answer = await Promise.race([
          primary(ingredients),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
          }),
        ]);
        const checked = checkStitched(answer, ingredients);
        if (checked) return checked;
        log("Brief writer gave an unusable text: using the template.");
      } catch (error) {
        // only the kind of failure: the text of an error could hold something it should not
        log(`Brief writer failed (${error instanceof Error && error.message === "timeout" ? "timeout" : "error"}): using the template.`);
      } finally {
        clearTimeout(timer);
      }
    }
    return templateBrief(ingredients, data);
  };
}
