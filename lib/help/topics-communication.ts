import type { HelpTopic } from "./types";

/**
 * Messages and announcements. These pages come from the messaging and
 * announcements design (docs/superpowers/specs/2026-12-15-messaging-and-announcements-design.md).
 * The handover and shift-swap cards are described from that design.
 */
export const COMMUNICATION: HelpTopic[] = [
  {
    id: "messages",
    title: "Messages: chats and groups",
    area: "Communication",
    module: "Messages",
    resource: "messages",
    tryAs: ["Grace Eze (Nurse)", "Kehinde Oyelaran (Doctor)", "Bukola Afolabi (Matron)"],
    summary: "Chat with one colleague, your department, your facility or the heads of departments.",
    steps: [
      "Open \"Messages\". The list on the left shows your chats, with groups first and then one-to-one chats, newest first. A number beside a chat is how many messages you have not read.",
      "Press a chat to open it. On a phone the list and the chat take turns: the chat fills the screen.",
      "To talk to someone new press \"New chat\", type in \"Search colleagues\" (name or role) and pick the person.",
      "Write under \"Write a message\" and press \"Send\". Enter also sends. Shift and Enter start a new line.",
      "To take back a message you sent, press \"Remove\" under it and confirm \"Remove message\".",
    ],
    goodToKnow: [
      "Groups are made for you. Your department group, your facility group and, for department heads, the Medical Director and the facility admin, a heads-of-departments group. Members are worked out from the staff list, so a new nurse in Paediatrics joins the Paediatrics group straight away.",
      "You can only remove your own message. Everyone then sees \"Message removed\". It is not deleted: it stays on record, marked as removed.",
      "Cleaners, porters and HMO representatives do not have chat. The demo keeps everything in one browser, so to see the other side of a chat, switch role.",
      "The Messages menu item shows your total unread count.",
    ],
    href: "/messages",
  },
  {
    id: "announcements",
    title: "Announcements and who may post",
    area: "Communication",
    module: "Announcements",
    resource: "announcements",
    tryAs: ["Halimat Bello-Abdulkadir (Group super admin)", "Tunde Adeyemi (Facility admin)", "Grace Eze (Nurse)"],
    summary: "Read notices from the group, your facility and your department, and post your own if you may.",
    steps: [
      "Open \"Announcements\". Urgent notices are at the top. Each shows who it is for, for example All facilities, a facility or a department.",
      "Press a notice to read it in full. Opening it marks it as read.",
      "If you may post, press \"New announcement\".",
      "Fill in the Title and the Message and pick \"Who should see this\". Turn on \"Mark as urgent\" if needed. Press \"Post\".",
      "As the sender, check the count on your notice, for example \"Read by 3 of 40\".",
    ],
    goodToKnow: [
      "Who may post: the group super admin to everyone, or to any facility or department. A facility admin and the facility's Medical Director to their own facility or its departments. Heads (such as a Matron) to their own facility, or to departments they head.",
      "Everyone else can read notices aimed at them but cannot post, so the \"New announcement\" button is hidden.",
      "You only see notices aimed at your group, facility or department. Cleaners, porters and HMO representatives do not get ordinary announcements.",
    ],
    href: "/announcements",
  },
  {
    id: "urgent-notices",
    title: "Urgent notices and the red bar",
    area: "Communication",
    module: "Announcements",
    resource: "announcements",
    tryAs: ["Grace Eze (Nurse)", "Comfort Ayodele (Cleaner)"],
    summary: "A safety notice that stays at the top of every page until you confirm you have seen it.",
    steps: [
      "When an urgent notice is aimed at you, a red bar appears across the top of every page, under the demo banner.",
      "Press \"Read\" to open the full text. Reading does not clear the bar.",
      "Press \"Got it\" to confirm. The bar goes away, or shows the next urgent notice. If there are several it says, for example, \"1 of 2\".",
      "To send one, post an announcement and turn on \"Mark as urgent\". The sender sees \"Acknowledged by\" a number of people out of the total.",
    ],
    goodToKnow: [
      "Only \"Got it\" counts as acknowledged. \"Read\" does not.",
      "Urgent notices also reach cleaners and porters at that facility or department, because safety news must reach everyone. HMO representatives never receive them.",
      "The same people who may post announcements may send urgent ones.",
    ],
    href: "/announcements",
  },
  {
    id: "chat-cards",
    title: "Handovers and shift-swap cards in chats",
    area: "Communication",
    module: "Messages",
    resource: "messages",
    tryAs: ["Grace Eze (Nurse)", "Bukola Afolabi (Matron)"],
    summary: "Work cards that appear inside chats, so a handover or a swap request lives where the conversation is.",
    steps: [
      "Handover: in your department group, use the \"Handover\" button to write a structured note: situation, background, assessment and what to do next. You can link it to one patient.",
      "Shift swap: when you press \"Ask for a swap\" on the roster, a swap card also appears in your one-to-one chat with that colleague.",
      "The colleague presses \"Accept\" or \"Decline\" on the card while it is pending.",
      "When the roster manager approves or rejects it, a short line such as \"Approved by Matron Okafor\" is added to the chat.",
    ],
    goodToKnow: [
      "This part of the demo is still being finished, so its buttons and wording may change slightly.",
      "A handover about a patient shows the patient's name to people who may open that patient's chart. For everyone else it says it is about a patient they are not caring for, with no name or clinical text. Opening the patient from it is recorded in the audit log.",
      "The swap card always shows the live state of the swap. It never keeps its own copy, so the card and the roster cannot disagree.",
    ],
    href: "/messages",
  },
];
