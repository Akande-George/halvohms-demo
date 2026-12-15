/**
 * The word lists Halvo uses to understand a question. Kept apart from the
 * scoring code so a word can be added without touching the logic.
 */

/** Small words that carry no meaning for finding a topic. They are dropped. */
export const STOP_WORDS = new Set(
  (
    "a an the and or but if of to in on at by for from with without into onto over under up down out off about " +
    "how do does did doing done can could would should will shall may might must i me my mine we our us you your " +
    "it its is are was were be been being am this that these those there here what which who whom whose when where why " +
    "please help want need like get got go just some any all also then than so not no yes as one new" +
    " show tell let know way thing things use using"
  ).split(" "),
);

/**
 * Words that mean the same thing in the demo. Every word in a group is treated
 * as the first word of the group, so "invoice" finds topics that say "bill".
 * Words are compared after stemming, so "prescriptions" and "prescription" are one word.
 */
export const SYNONYM_GROUPS: string[][] = [
  ["vital", "vitals", "observation", "observations", "obs", "bp", "temperature", "pulse", "spo2"],
  ["prescribe", "prescription", "prescribing", "rx", "eprescription"],
  ["bill", "billing", "invoice", "invoices", "charge"],
  ["hmo", "insurance", "insurer", "nhia", "scheme"],
  ["admit", "admission", "admitted", "admitting"],
  ["swap", "swaps", "exchange", "trade"],
  ["notice", "announcement", "announcements", "broadcast", "bulletin"],
  ["register", "registration", "enrol", "enroll", "signup"],
  ["dispense", "dispensing", "dispensed"],
  ["drug", "drugs", "medicine", "medication", "meds", "tablet", "tablets"],
  ["lab", "laboratory", "sample", "specimen"],
  ["imaging", "scan", "xray", "radiology", "ultrasound", "ct", "mri"],
  ["leave", "holiday", "vacation", "absence"],
  ["reset", "restart", "refresh", "wipe"],
  ["appointment", "booking", "appointments"],
  ["roster", "rota", "shift", "shifts", "schedule"],
  ["theatre", "surgery", "operation", "operating", "surgical"],
  ["payment", "pay", "paying", "cash", "receipt", "receipts"],
  ["message", "messages", "chat", "chats", "dm"],
  ["handover", "hand", "handoff"],
  ["vaccine", "vaccination", "immunisation", "immunization", "immunise", "jab"],
  ["pregnancy", "pregnant", "antenatal", "anc"],
  ["birth", "labour", "labor", "delivery", "partograph"],
  ["diagnosis", "diagnose", "icd", "icd10"],
  ["facility", "branch", "clinic", "hospital"],
  ["staff", "employee", "worker", "colleague"],
  ["licence", "license", "licences", "licenses"],
  ["stock", "inventory", "supplies", "store"],
  ["death", "died", "deceased", "dead"],
  ["claim", "claims"],
  ["preauthorisation", "preauth", "authorisation", "authorization", "preauthorization"],
  ["role", "person", "login", "signin"],
  ["queue", "waiting", "walkin"],
  ["discharge", "discharged"],
  ["note", "notes", "soap"],
];

/** Short replies to greetings and chat that is not a question about the demo. */
export const SMALL_TALK = {
  greeting: /^(hi|hello|hey|hiya|good (morning|afternoon|evening)|greetings|howdy)\b[\s!.,]*(halvo)?[\s!.]*$/i,
  thanks: /^(thanks|thank you|thank u|thx|cheers|ok thanks|great,? thanks)\b[\s\w!.,]*$/i,
  about: /^(who are you|what are you|what is halvo|what's halvo|what can you do|what do you do|are you (a )?(bot|robot|human|ai))\b[\s?!.]*$/i,
  help: /^(help|help me|\?+|i need help|i'?m stuck|stuck)[\s?!.]*$/i,
} as const;
