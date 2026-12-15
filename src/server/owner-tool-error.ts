/** A refusal a tool gives the model in words (and the owner, through it): the reason a call could not be made. */
export class OwnerToolError extends Error {}

/** Refuses a tool's call with its reason in words: the model reads it and tells the owner. */
export const refuse = (message: string): never => {
  throw new OwnerToolError(message);
};
