import type { HelpTopic } from "./types";

/**
 * Messages and announcements. Wording follows the real screens
 * (components/organisms/messages, announcements and roster/swap-dialog.tsx).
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
      "Press a chat to open it. On a phone the list and the chat take turns: the chat fills the screen. Messages are grouped under day dividers such as \"Today\", and each colleague has a round coloured avatar with their initials beside the first message of a run.",
      "To talk to someone new press \"New chat\", type in \"Search colleagues\" (name or role) and pick the person.",
      "Write under \"Write a message\" and press \"Send\". Enter also sends. Shift and Enter start a new line.",
      "To take back a message you sent, point at it and press the \"Remove message\" icon beside it, then confirm \"Remove message\" in the box that opens.",
    ],
    goodToKnow: [
      "Groups are made for you. Your department group, your facility group and, for leaders, a heads group: department heads, role heads such as the Matron or the chief pharmacist, the Medical Director and the facility admin. Members are worked out from the staff list, so a new nurse in Paediatrics joins the Paediatrics group straight away.",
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
      "As the sender, check the count on your notice. An ordinary notice shows \"Read by 3 of 40\"; an urgent one shows \"Acknowledged by 3 of 40\".",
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
    tryAs: ["Grace Eze (Nurse)", "Sunday Ojo (Porter)"],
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
    // Cleaners and porters have no Announcements page, so they get their own topic that links to their task list
    id: "urgent-notices-tasks",
    title: "Urgent notices for cleaners and porters",
    area: "Communication",
    module: "Tasks",
    resource: "tasks",
    tryAs: ["Comfort Ayodele (Cleaner)", "Sunday Ojo (Porter)"],
    summary: "A red bar across the top tells you about a safety notice. Press \"Got it\" once you have seen it.",
    steps: [
      "When a safety notice is aimed at you, a red bar appears across the top of every page, including \"My tasks\".",
      "Press \"Read\" to open the full text.",
      "Press \"Got it\" to confirm. The bar goes away, or shows the next urgent notice.",
    ],
    goodToKnow: [
      "Only \"Got it\" counts as acknowledged. \"Read\" does not.",
      "You do not get ordinary announcements, only urgent ones for your facility or department.",
    ],
    href: "/tasks",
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
      "Handover: open your department group and press \"Handover\" next to the message box. The \"Shift handover\" form opens.",
      "Optionally pick a patient, then fill in the four headings: \"Situation\", \"Background\", \"Assessment\" and \"What to do next\". Press \"Post handover\".",
      "The handover appears in the chat as a card with the four headings. If it is about a patient, the patient's name links to their chart.",
      "Shift swap: on \"Roster and on-call\", press \"Ask for a swap\", choose a colleague and a reason, then \"Send request\". The box changes to \"Request sent\"; press \"Open chat\" to see the card in your one-to-one chat.",
      "The colleague sees a \"Shift swap request\" card marked Pending and presses \"Accept\" or \"Decline\". \"Open roster\" on the card goes to the roster.",
      "When the roster manager approves or does not approve it, a short line such as \"Approved by Matron Bukola Afolabi\" is added to the chat and the card's badge changes.",
    ],
    goodToKnow: [
      "The \"Handover\" button only shows in a department group, and only to people who may post a handover there.",
      "The full handover card is shown only to clinical staff: doctors, nurses and others who can read clinical or nursing notes, and who may open that patient's chart. Everyone else in the group, such as a cashier or front desk officer, only sees \"Handover about a patient you are not caring for\", with no name or clinical text. The same goes for a handover with no patient chosen, because its text can still name someone. The first time you see a handover card in full, it is recorded in the audit log.",
      "The swap card always shows the live state of the swap (Pending, Accepted, Declined, Approved, Not approved or Cancelled). It never keeps its own copy, so the card and the roster cannot disagree. Roster conflicts, such as a night shift followed by an early one, are listed in a yellow box on the card.",
      "Only the colleague the swap was asked of sees \"Accept\" and \"Decline\", and only while it is pending.",
    ],
    href: "/messages",
  },
];
