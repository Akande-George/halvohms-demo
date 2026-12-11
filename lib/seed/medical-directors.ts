/**
 * One Medical Director for each facility. Every other doctor is a Medical
 * Officer. Fixed details (no random numbers), so other seeded records stay
 * the same. The Ilorin Medical Director is a second doctor sign-in on the
 * role picker, next to the Medical Officer.
 */
import type { Gender, ID } from "@/lib/types";
import { pad } from "@/lib/utils/ids";
import { dateFromNow, stamp, type SeedContext } from "./context";
import { dep, FAC } from "./organisation";
import { emailDomain } from "./profile";

const DIRECTORS: { given: string; family: string; gender: Gender; facility: ID; title: string; phone: string; licence: string; hireDate: string; demo: boolean }[] = [
  { given: "Abdulwahab", family: "Olarewaju", gender: "male", facility: FAC.ILR, title: "Medical Director, consultant family physician", phone: "+2348033190274", licence: "MDCN/F/20417", hireDate: "2018-02-01", demo: true },
  { given: "Ebere", family: "Fashola", gender: "female", facility: FAC.LAG, title: "Medical Director", phone: "+2348025561937", licence: "MDCN/F/27753", hireDate: "2019-07-15", demo: false },
  { given: "Mariam", family: "Jimoh", gender: "female", facility: FAC.OFA, title: "Medical Director", phone: "+2348067719420", licence: "MDCN/F/33091", hireDate: "2021-04-06", demo: false },
];

export function addMedicalDirectors(ctx: SeedContext): void {
  for (const d of DIRECTORS) {
    const n = ctx.db.practitioners.length + 1;
    ctx.db.practitioners.push({
      id: `stf-${pad(n, 3)}`,
      resourceType: "Practitioner",
      ...stamp(d.facility, new Date(`${d.hireDate}T08:00:00Z`).toISOString()),
      staffNumber: `${ctx.profile.code}-${pad(n, 4)}`,
      name: { prefix: "Dr", given: d.given, family: d.family },
      gender: d.gender,
      phone: d.phone,
      email: `${d.given}.${d.family}@${emailDomain(ctx.profile)}`.toLowerCase(),
      role: "doctor",
      title: d.title,
      facilityIds: [d.facility],
      departmentId: dep(d.facility, "gopd"),
      grade: "attending",
      medicalDirectorOf: d.facility,
      licence: { number: d.licence, regulator: "MDCN", issuedDate: dateFromNow(ctx, -200), expiryDate: dateFromNow(ctx, 165) },
      twoFactorEnabled: true,
      employmentStatus: "active",
      hireDate: d.hireDate,
      ...(d.demo ? { demoVariant: true } : {}),
    });
  }
}
