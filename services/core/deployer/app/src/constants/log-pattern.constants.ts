/* eslint-disable no-control-regex -- control characters are what these patterns look for */
// A colour or cursor sequence, a title or hyperlink sequence, or any other escape sequence.
export const ESCAPE_SEQUENCE = /\x1b(?:\[[0-?]*[ -/]*[@-~]|[\]PX^_][^\x07\x1b]*(?:\x07|\x1b\\)|[ -/]*[0-~])/g;
// The start of one, or of a Windows line ending, at the end of a chunk.
export const UNFINISHED_SEQUENCE = /(?:\x1b(?:\[[0-?]*[ -/]*|[\]PX^_][^\x07\x1b]*\x1b?|[ -/]*)|\r)$/;
export const UNFINISHED_SEQUENCE_MAX_LENGTH = 4_096;
export const LINE_ENDING = /\r\n?/g;
export const CONTROL_CHARACTER = /[\x00-\x08\x0b-\x1f\x7f-\x9f]/g;
