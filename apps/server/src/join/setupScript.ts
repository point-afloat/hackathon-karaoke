// The setup script a signed-in player downloads: the template of apps/hook/market-setup.py with the market's address, the team token and
// the player's GitHub login written in as Python string literals. A value is written as a JSON string with every non-ASCII character
// escaped, which is also a valid Python string literal, so nothing in a value can end the string or add code.
export type SetupValues = { url: string; token: string; player: string };

const literal = (value: string): string =>
  JSON.stringify(value).replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);

export function renderSetupScript(template: string, values: SetupValues): string {
  const slots: Record<string, string> = { '"@@MARKET_URL@@"': values.url, '"@@MARKET_TOKEN@@"': values.token, '"@@MARKET_PLAYER@@"': values.player };
  let text = template;
  for (const [slot, value] of Object.entries(slots)) {
    if (!text.includes(slot)) throw new Error(`the setup template has no ${slot}`);
    text = text.split(slot).join(literal(value));
  }
  return text;
}
