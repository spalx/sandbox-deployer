// Colours, cursor moves and window titles that build tools print for a terminal.
// eslint-disable-next-line no-control-regex
const TERMINAL_SEQUENCES = /\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\)|[@-Z\\-_])/g;

export function plainText(output: string): string {
  return output.replace(TERMINAL_SEQUENCES, '').replace(/\r\n?/g, '\n');
}
