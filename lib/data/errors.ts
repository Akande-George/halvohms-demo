/**
 * Errors the data layer throws. Pages catch these and show a friendly message.
 */

/** The user is not signed in to the demo. */
export class NotSignedInError extends Error {
  constructor() {
    super("Please pick a demo role first.");
    this.name = "NotSignedInError";
  }
}

/** The user's role does not allow this action. */
export class PermissionError extends Error {
  constructor(message = "Your role does not allow this action.") {
    super(message);
    this.name = "PermissionError";
  }
}

/**
 * The user may not open this patient's record (wrong facility, or not their
 * HMO's enrollee). Clinicians can use break-glass access to override, with a reason.
 */
export class PatientAccessError extends Error {
  constructor(
    public readonly patientId: string,
    public readonly canBreakGlass: boolean,
  ) {
    super("This patient is not registered at your facility.");
    this.name = "PatientAccessError";
  }
}

/** A record could not be found. */
export class NotFoundError extends Error {
  constructor(what: string, id: string) {
    super(`${what} not found (${id}).`);
    this.name = "NotFoundError";
  }
}

/** A business rule blocked the action, e.g. not enough stock to dispense. */
export class RuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RuleError";
  }
}
