/** Name and address pools for generating realistic (but fake) Nigerian patients. */

export const MALE_GIVEN = [
  "Abdullahi", "Ibrahim", "Musa", "Yusuf", "Abdulrahman", "Tunde", "Segun", "Femi", "Kunle", "Olumide",
  "Chukwuemeka", "Emeka", "Chinedu", "Ikechukwu", "Obinna", "Uchenna", "Babatunde", "Adewale", "Kayode", "Sodiq",
  "Tajudeen", "Lukman", "Rasheed", "Gbenga", "Victor", "Samuel", "Daniel", "Ahmed", "Suleiman", "Olamide",
];

export const FEMALE_GIVEN = [
  "Fatimah", "Aisha", "Zainab", "Hauwa", "Amina", "Halimat", "Kafayat", "Ronke", "Bukola", "Funmilayo",
  "Yetunde", "Folake", "Titilayo", "Adaeze", "Chiamaka", "Ngozi", "Nkechi", "Ifeoma", "Blessing", "Grace",
  "Esther", "Mercy", "Ruth", "Deborah", "Rukayat", "Maryam", "Temitope", "Omolara", "Bisola", "Kehinde",
];

export const MIDDLE_NAMES = ["Oluwaseun", "Adebola", "Chinonso", "Abiodun", "Ayomide", "Ifeanyi", "Olayinka", "Damilola", "Nneka", "Opeyemi"];

export const FAMILY_NAMES = [
  // Yoruba (common in Ilorin, Offa and Lagos)
  "Adebayo", "Ogunleye", "Olawale", "Afolabi", "Adeyemi", "Bakare", "Akinola", "Ogunbiyi", "Oladipo", "Ajayi",
  "Balogun", "Ilori", "Abdulkadir", "Saliu", "Raji", "Lawal", "Bello", "Alabi", "Oyewole", "Jimoh",
  "Olanrewaju", "Abdulsalam", "Mustapha", "Adekunle", "Oyebanji",
  // Igbo
  "Okafor", "Nwachukwu", "Eze", "Obi", "Okonkwo", "Nwosu", "Okeke", "Chukwu", "Igwe", "Anyanwu",
  // Hausa and northern
  "Abubakar", "Mohammed", "Garba", "Danjuma", "Sani", "Usman",
  // South-south
  "Etim", "Okon", "Udoh", "Effiong", "Johnson",
];

export interface AddressPool {
  city: string;
  state: string;
  streets: { line: string; lga: string }[];
}

export const ADDRESSES: Record<"ilorin" | "lagos" | "offa", AddressPool> = {
  ilorin: {
    city: "Ilorin",
    state: "Kwara",
    streets: [
      { line: "Taiwo Road", lga: "Ilorin West" },
      { line: "Unity Road", lga: "Ilorin West" },
      { line: "Tanke Oke-Odo", lga: "Ilorin South" },
      { line: "Fate Road", lga: "Ilorin South" },
      { line: "Gaa Akanbi", lga: "Ilorin South" },
      { line: "Sabo Oke", lga: "Ilorin West" },
      { line: "Agbo Oba", lga: "Ilorin West" },
      { line: "Oke Oyi Road", lga: "Ilorin East" },
      { line: "Basin Road", lga: "Ilorin East" },
      { line: "Adewole Estate", lga: "Ilorin West" },
    ],
  },
  lagos: {
    city: "Lagos",
    state: "Lagos",
    streets: [
      { line: "Admiralty Way, Lekki Phase 1", lga: "Eti-Osa" },
      { line: "Allen Avenue, Ikeja", lga: "Ikeja" },
      { line: "Herbert Macaulay Way, Yaba", lga: "Lagos Mainland" },
      { line: "Ogunlana Drive, Surulere", lga: "Surulere" },
      { line: "Awolowo Road, Ikoyi", lga: "Eti-Osa" },
      { line: "Ajose Adeogun Street, Victoria Island", lga: "Eti-Osa" },
      { line: "Isheri Road, Ojodu", lga: "Ikeja" },
      { line: "Ago Palace Way, Okota", lga: "Oshodi-Isolo" },
      { line: "Ikota Road, Ajah", lga: "Eti-Osa" },
    ],
  },
  offa: {
    city: "Offa",
    state: "Kwara",
    streets: [
      { line: "Ojomu Road", lga: "Offa" },
      { line: "Ibrahim Taiwo Road", lga: "Offa" },
      { line: "Owode Market Road", lga: "Offa" },
      { line: "Igbonna Street", lga: "Offa" },
      { line: "Ijagbo Road", lga: "Oyun" },
    ],
  },
};

export const OCCUPATIONS = [
  "Trader", "Teacher", "Civil servant", "Banker", "Farmer", "Tailor", "Student", "Engineer", "Driver",
  "Electrician", "Retiree", "Accountant", "Business owner", "Fashion designer", "Software developer", "Artisan",
];

/** Fictional employers for HMO-covered patients. */
export const EMPLOYERS = [
  "Kwara State Civil Service",
  "Federal Civil Service (Ilorin zonal office)",
  "Greenfield Agro Ltd",
  "Coastline Bank Plc",
  "Lekki Textiles Ltd",
  "Bluewave Logistics Ltd",
  "Offa Cement Works Ltd",
  "Harmony Schools Ltd",
];

export const NEXT_OF_KIN_RELATIONS = ["Spouse", "Brother", "Sister", "Father", "Mother", "Son", "Daughter", "Uncle"];
