// The little troubles of visitors: keys only, the viewer has the words. The sim never sees text.
export const VISITOR_PROBLEMS = [
  "lost_mitten",
  "lost_child_hat",
  "cold_hands",
  "wrong_stall",
  "sticky_cinnamon",
  "snowball_in_scarf",
  "tangled_lights",
  "lost_gift_list",
  "no_change",
  "frozen_nose",
  "stuck_in_garland",
  "wants_a_selfie",
  "dropped_chestnuts",
  "lost_the_group",
] as const;
export type VisitorProblem = (typeof VISITOR_PROBLEMS)[number];
