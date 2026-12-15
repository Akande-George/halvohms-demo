/**
 * A starting set of staff chats, shift handovers and announcements, so the
 * Messages page is alive on first open. Fixed choices (no random numbers), so
 * nothing else in the seed moves. Times are relative to "now".
 *
 * Group chat ids are written out here ("conv-dep-…", "conv-fac-…",
 * "conv-heads-…") to match lib/data/messaging-groups.ts. That file is not
 * imported here because the data layer imports the seed.
 */
import type { Audience, Communication, HandoverNote, ID, ISODateTime, Practitioner } from "@/lib/types";
import { can } from "@/lib/permissions";
import { stamp, type SeedContext } from "./context";
import { dep, FAC } from "./organisation";

const minutesAgo = (ctx: SeedContext, minutes: number): ISODateTime => new Date(ctx.now.getTime() - minutes * 60_000).toISOString();
const hoursAgo = (ctx: SeedContext, hours: number): ISODateTime => minutesAgo(ctx, Math.round(hours * 60));

/** [who sent it (full name), text, hours ago] */
type Line = [string, string, number];

export function seedMessaging(ctx: SeedContext): void {
  const staff = ctx.db.practitioners;
  const byName = (full: string): Practitioner => {
    const p = staff.find((s) => `${s.name.given} ${s.name.family}` === full);
    if (!p) throw new Error(`Messaging seed: no staff member called ${full}`);
    return p;
  };
  let n = 0;
  const add = (c: Omit<Communication, "id" | "resourceType" | "recordStatus" | "createdBy" | "createdAt" | "updatedBy" | "updatedAt" | "priority"> & { priority?: "routine" | "urgent" }): Communication => {
    n += 1;
    const record: Communication = {
      id: `com-${String(n).padStart(4, "0")}`,
      resourceType: "Communication",
      ...stamp(c.facilityId, c.sent, c.senderId),
      priority: "routine",
      ...c,
    };
    ctx.db.communications.push(record);
    return record;
  };
  const chat = (conversationId: ID, facilityId: ID, lines: Line[]) => {
    for (const [who, text, hours] of lines) add({ facilityId, category: "message", conversationId, senderId: byName(who).id, sent: hoursAgo(ctx, hours), text });
  };

  // ─── Group chats ──────────────────────────────────────────────────────
  chat(`conv-dep-${dep(FAC.ILR, "med")}`, FAC.ILR, [
    ["Chinedu Okafor", "Good morning team. Ward round starts at 9 on the male medical ward. Please have the overnight results ready.", 23],
    ["Abiodun Ajayi", "Morning sir. Potassium on the heart failure patient came back 3.1, I have started replacement.", 22.5],
    ["Chinedu Okafor", "Thanks. Repeat it in 6 hours and let me know the result.", 22.2],
    ["Abiodun Ajayi", "Will do. Also, the malaria patient in bed 4 is now afebrile after the second dose of artesunate.", 21],
    ["Chinedu Okafor", "Good. Switch to oral artemether-lumefantrine tomorrow if he tolerates feeds.", 20.5],
    ["Abiodun Ajayi", "Noted. The chest X-ray for the pneumonia patient is still pending in radiology. I have called them.", 14],
    ["Chinedu Okafor", "Please escalate if it is not done by 4pm. I do not want to delay antibiotics review.", 13.5],
    ["Abiodun Ajayi", "Repeat potassium is 3.8. Replacement can stop.", 9],
    ["Abiodun Ajayi", "Evening round done. Two patients are fit for discharge tomorrow morning, summaries drafted.", 4],
    ["Chinedu Okafor", "Well done. I will sign the summaries first thing.", 3.5],
  ]);
  chat(`conv-fac-${FAC.ILR}`, FAC.ILR, [
    ["Tunde Adeyemi", "Reminder: the fire drill is on Thursday at 11am. Please know your nearest exit.", 20],
    ["Bukola Afolabi", "Wards will be briefed at handover. Please keep corridors clear of trolleys.", 19],
    ["Emeka Obi", "The card payment machine at the main cashier point is back online.", 6],
  ]);
  chat(`conv-fac-${FAC.LAG}`, FAC.LAG, [
    ["Adaeze Nwosu", "Generator service is booked for Saturday morning. Expect a short power switch-over.", 18],
    ["Zainab Mohammed", "Paediatric clinic will start 30 minutes early on Saturday to avoid the generator work.", 17],
    ["Esther Udoh", "Cashiers: HMO co-payments must be collected before the patient leaves the desk.", 5],
  ]);
  chat(`conv-fac-${FAC.OFA}`, FAC.OFA, [
    ["Mariam Jimoh", "Immunisation clinic is on Tuesday and Friday this month. Please tell mothers at antenatal.", 21],
    ["Kafayat Oyewole", "We are low on BCG vials. I have asked Ilorin for a transfer.", 8],
  ]);
  chat(`conv-heads-${FAC.ILR}`, FAC.ILR, [
    ["Bukola Afolabi", "Bed pressure again today: the male medical ward is full and two patients are waiting in emergency for a bed.", 12],
    ["Tunde Adeyemi", "The oxygen plant technician confirmed maintenance tonight. We will rely on cylinders from 10pm to 2am. Please check your wards have enough.", 8],
    ["Olumide Bankole", "Tomorrow's theatre list has four cases. I will move the least urgent one if the cylinders are short.", 6],
    ["Abdulwahab Olarewaju", "Agreed. Please keep emergency theatre free during the maintenance window, and tell me early if bed pressure gets worse.", 5],
  ]);

  // ─── One-to-one chats ─────────────────────────────────────────────────
  let convNo = 0;
  const direct = (a: string, b: string, facilityId: ID, startHours: number, lines: Line[]): ID => {
    convNo += 1;
    const id = `conv-${String(convNo).padStart(4, "0")}`;
    const first = byName(a);
    ctx.db.conversations.push({ id, ...stamp(facilityId, hoursAgo(ctx, startHours), first.id), kind: "direct", memberIds: [first.id, byName(b).id] });
    chat(id, facilityId, lines);
    return id;
  };
  direct("Abiodun Ajayi", "Maryam Sulaiman", FAC.ILR, 10, [
    ["Abiodun Ajayi", "Sister, please recheck the blood pressure on bed 6 in an hour. If it stays above 160 systolic, call me.", 10],
    ["Maryam Sulaiman", "Okay doctor. It was 168/98 at 2pm. I will repeat at 3 and call you.", 9.8],
    ["Maryam Sulaiman", "Repeat is 150/90. Patient says the headache has settled.", 8.7],
  ]);
  direct("Maryam Sulaiman", "Grace Eze", FAC.ILR, 7, [
    ["Maryam Sulaiman", "Can you cover my break at 1pm? I am on the male medical ward.", 7],
    ["Grace Eze", "Yes, I am free then. I will come over from maternity.", 6.8],
  ]);
  direct("Ibrahim Salihu", "Kehinde Oyelaran", FAC.ILR, 12, [
    ["Ibrahim Salihu", "Doctor, the prescription for amoxicillin 500mg has a dose of 5g daily. I think a decimal slipped. Did you mean 500mg three times daily?", 12],
    ["Kehinde Oyelaran", "Yes, 500mg three times a day for 5 days. I have corrected it, please check.", 11.7],
    ["Ibrahim Salihu", "Seen it, thank you. Dispensing now.", 11.5],
  ]);
  direct("Segun Akinola", "Aisha Abdullahi", FAC.ILR, 5, [
    ["Segun Akinola", "The haemoglobin on your emergency patient is 6.2 g/dL. I have flagged it as critical and phoned the ward.", 5],
    ["Aisha Abdullahi", "Thank you. I am arranging cross-matching now. Please keep the sample for repeat.", 4.9],
    ["Segun Akinola", "Sample is kept. Blood bank has two units of group O positive ready.", 4.7],
    ["Aisha Abdullahi", "Perfect. Please send them to emergency.", 4.6],
  ]);
  direct("Emeka Obi", "Ruqayyah Olatunji", FAC.ILR, 3, [
    ["Emeka Obi", "The patient at your desk says she already paid the registration fee. I cannot see it in the system.", 3],
    ["Ruqayyah Olatunji", "She paid by transfer this morning. I have her receipt number: I will send her to you with the slip.", 2.8],
  ]);
  const matronChat = direct("Bukola Afolabi", "Maryam Sulaiman", FAC.ILR, 26, [
    ["Bukola Afolabi", "Maryam, please make sure the drug round on the male medical ward starts by 6pm tonight.", 26],
    ["Maryam Sulaiman", "Yes Matron, we will start at 6 sharp.", 25.5],
    ["Bukola Afolabi", "Thank you. I will look at your swap request after the round.", 24.5],
  ]);

  // The pending shift swap appears as a card in the chat between the two colleagues
  const swap = ctx.db.swapRequests.find((s) => s.swapStatus === "pending" && s.fromPractitionerId === byName("Maryam Sulaiman").id);
  if (swap) {
    add({
      facilityId: swap.facilityId,
      category: "swap",
      conversationId: matronChat,
      senderId: swap.fromPractitionerId,
      sent: hoursAgo(ctx, 24),
      text: `Asked to swap a shift. Reason: ${swap.reason}.`,
      aboutSwapId: swap.id,
    });
  }

  // ─── Handovers in the Ilorin Internal medicine group ──────────────────
  const medGroup = `conv-dep-${dep(FAC.ILR, "med")}`;
  const inpatientWith = (word: string) => {
    const enc = ctx.db.encounters.find(
      (e) => e.facilityId === FAC.ILR && e.class === "IMP" && e.encounterStatus === "in-progress" && e.departmentId === dep(FAC.ILR, "med") &&
        ctx.db.conditions.some((c) => c.encounterId === e.id && c.code.display.toLowerCase().includes(word)),
    );
    const patient = enc && ctx.db.patients.find((p) => p.id === enc.patientId);
    return patient ? { patient, name: `${patient.name.given} ${patient.name.family}`, he: patient.gender === "female" ? "She" : "He" } : undefined;
  };
  const handover = (who: string, hours: number, patientId: ID, note: HandoverNote) =>
    add({ facilityId: FAC.ILR, category: "handover", conversationId: medGroup, senderId: byName(who).id, sent: hoursAgo(ctx, hours), subjectPatientId: patientId, handover: note });
  const hf = inpatientWith("heart failure");
  if (hf) {
    handover("Abiodun Ajayi", 11, hf.patient.id, {
      situation: `${hf.name} is on day 3 of admission with decompensated heart failure on the male medical ward. Breathlessness is improving on furosemide.`,
      background: "Known hypertensive, admitted with leg swelling and breathlessness lying flat. Echo showed reduced ejection fraction. Potassium was low on admission and has been replaced.",
      assessment: `${hf.he} is sitting out of bed, oxygen saturation 95% on room air, chest clearing, weight down 2 kg since admission. Urine output is adequate.`,
      recommendation: "Continue daily weight and fluid chart. Repeat urea, electrolytes and creatinine tomorrow morning. Review for step-down to oral furosemide and plan discharge in 2 days if stable.",
    });
  }
  const dm = inpatientWith("diabetes");
  if (dm) {
    handover("Chinedu Okafor", 4, dm.patient.id, {
      situation: `${dm.name} has persistently high blood glucose overnight, 14 to 18 mmol/L, despite the usual insulin dose.`,
      background: "Type 2 diabetes on metformin at home, admitted with a foot infection. Insulin sliding scale started on admission. No hypoglycaemia so far.",
      assessment: `${dm.he} is alert and eating well. Infection markers are improving on antibiotics. The high readings may be from the infection and a late evening snack.`,
      recommendation: "Increase the evening basal insulin by 4 units and check glucose at 2am and 6am. Ask the dietitian to see the patient. Call the on-call doctor if glucose is above 20 or below 4.",
    });
  }

  // ─── Announcements ────────────────────────────────────────────────────
  const notice = (who: string, audience: Audience, facilityId: ID | null, hours: number, title: string, text: string, priority: "routine" | "urgent" = "routine") =>
    add({ facilityId, category: "announcement", priority, audience, senderId: byName(who).id, sent: hoursAgo(ctx, hours), title, text });
  notice("Halimat Bello-Abdulkadir", { scope: "group" }, null, 30, "Annual staff licence renewal reminder",
    "All clinical staff must submit their renewed professional licence to HR before the end of the month. Staff with expired licences cannot be placed on the rota.");
  const oxygen = notice("Tunde Adeyemi", { scope: "facility", facilityId: FAC.ILR }, FAC.ILR, 3, "Oxygen plant maintenance tonight",
    "The oxygen plant will be serviced tonight. Use cylinders from 10pm to 2am. Wards must check their cylinder stock and keep a spare at each bedside that needs oxygen.", "urgent");
  notice("Adaeze Nwosu", { scope: "facility", facilityId: FAC.LAG }, FAC.LAG, 28, "Generator service on Saturday",
    "The generator will be serviced on Saturday from 7am to 10am. Non-urgent procedures should be planned around the switch-over.");
  notice("Mariam Jimoh", { scope: "facility", facilityId: FAC.OFA }, FAC.OFA, 40, "New clinic hours from Monday",
    "From Monday the clinic opens at 7:30am and the last patient is registered at 3:30pm. Emergencies are still seen at any hour and referred to Ilorin if needed.");
  notice("Chinedu Okafor", { scope: "department", facilityId: FAC.ILR, departmentId: dep(FAC.ILR, "med") }, FAC.ILR, 22, "Journal club on Friday",
    "Journal club is on Friday at 2pm in the seminar room. Topic: newer treatments for heart failure. Please read the paper circulated by email.");
  notice("Bukola Afolabi", { scope: "department", facilityId: FAC.ILR, departmentId: dep(FAC.ILR, "nursing") }, FAC.ILR, 36, "Hand hygiene audit next week",
    "The infection control team will audit hand hygiene on all wards next week. Please make sure alcohol rub is stocked at every bed.");

  // About a third of the people the oxygen notice reached have already acknowledged it
  const audience = staff.filter(
    (p) => p.employmentStatus === "active" && p.facilityIds.includes(FAC.ILR) && p.role !== "hmo-rep" && p.id !== oxygen.senderId && (can(p, "messages", "view") || p.role === "cleaner" || p.role === "porter"),
  );
  audience.forEach((p, i) => {
    if (i % 3 !== 0) return;
    const readAt = minutesAgo(ctx, 150 - (i % 10) * 10);
    ctx.db.readReceipts.push({
      id: `rcp-${String(ctx.db.readReceipts.length + 1).padStart(4, "0")}`,
      ...stamp(FAC.ILR, readAt, p.id),
      practitionerId: p.id,
      communicationId: oxygen.id,
      readAt,
      acknowledgedAt: readAt,
    });
  });
}
