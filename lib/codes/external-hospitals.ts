/**
 * Hospitals outside the group that patients are often referred to: Nigeria's
 * public teaching hospitals and federal medical centres. Only names and
 * places are listed; the doctor types a phone or email when they have one.
 * Any other hospital can be typed in by hand.
 */
export interface ExternalHospital {
  id: string;
  name: string;
  city: string;
  state: string;
}

export const EXTERNAL_HOSPITALS: ExternalHospital[] = [
  { id: "ext-uith", name: "University of Ilorin Teaching Hospital", city: "Ilorin", state: "Kwara" },
  { id: "ext-luth", name: "Lagos University Teaching Hospital", city: "Idi-Araba, Lagos", state: "Lagos" },
  { id: "ext-lasuth", name: "Lagos State University Teaching Hospital", city: "Ikeja", state: "Lagos" },
  { id: "ext-uch", name: "University College Hospital", city: "Ibadan", state: "Oyo" },
  { id: "ext-oauthc", name: "Obafemi Awolowo University Teaching Hospitals Complex", city: "Ile-Ife", state: "Osun" },
  { id: "ext-lth", name: "LAUTECH Teaching Hospital", city: "Ogbomoso", state: "Oyo" },
  { id: "ext-fmc-abk", name: "Federal Medical Centre, Abeokuta", city: "Abeokuta", state: "Ogun" },
  { id: "ext-nhi-abuja", name: "National Hospital Abuja", city: "Abuja", state: "FCT" },
  { id: "ext-abuth", name: "Ahmadu Bello University Teaching Hospital", city: "Zaria", state: "Kaduna" },
  { id: "ext-unth", name: "University of Nigeria Teaching Hospital", city: "Enugu", state: "Enugu" },
  { id: "ext-ubth", name: "University of Benin Teaching Hospital", city: "Benin City", state: "Edo" },
  { id: "ext-aminu-kano", name: "Aminu Kano Teaching Hospital", city: "Kano", state: "Kano" },
];

export function findExternalHospital(id: string): ExternalHospital | undefined {
  return EXTERNAL_HOSPITALS.find((h) => h.id === id);
}
