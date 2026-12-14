// PLACEHOLDER SEED DATA for the Muhoroni pilot.
// Every business, person and phone number below is FICTIONAL and exists only to
// demonstrate the app. Public facility names are used as examples and their
// details (location, hours, phone) must be verified before launch.
// All seed records carry `sample: true` so they can be removed in one step.

import { WARDS } from './regions.js'

// Deterministic pseudo-random numbers so the seed is identical on every device
function rng(seed) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}
const rand = rng(20261214)
const pick = (arr) => arr[Math.floor(rand() * arr.length)]
const wardById = Object.fromEntries(WARDS.map((w) => [w.id, w]))

function near(wardId, spread = 0.018) {
  const [lat, lng] = wardById[wardId].center
  return [+(lat + (rand() - 0.5) * spread).toFixed(5), +(lng + (rand() - 0.5) * spread).toFixed(5)]
}

function offerings(str) {
  return str.split(';').map((p) => {
    const [name, price, unit] = p.split(':')
    return { name: name.trim(), price: price ? Number(price) : null, unit: unit || '' }
  })
}

let phoneSeq = 100
const fakePhone = () => `07000${String(phoneSeq++).padStart(5, '0')}` // 0700 00x xxx: not real numbers

const STD = 'Mon–Sat 7:30am–6:30pm'

// [name, category, subCategory, ward, subLocation, description, offerings, hours]
const BUSINESSES = [
  // Agribusiness
  ['Kibigori Agro-Vet Centre', 'agri', 'Agro-vets', 'miwani', 'Kibigori', 'Seeds, fertiliser, animal feeds and vet drugs. Free advice on cane and maize pests.', 'DAP fertiliser 50kg:3800;CAN fertiliser 50kg:3200;Dairy meal 70kg:2600;Farm visit (vet):1000', STD],
  ['Miwani Shamba Inputs', 'agri', 'Input suppliers', 'miwani', 'Miwani Town', 'Certified seed, herbicides and knapsack sprayers for cane and rice farmers.', 'Hybrid maize seed 2kg:650;Herbicide 1L:900;Knapsack sprayer:3500', STD],
  ['Chemelil Tractor Hire Services', 'agri', 'Tractor/plough hire', 'chemelil', 'Chemelil Town', 'Ploughing, harrowing and ridging for cane plots. Book 3 days ahead in season.', 'Ploughing:4500:per acre;Harrowing:3500:per acre;Ridging:3000:per acre', 'Daily 6am–6pm'],
  ['Kopere Cane Haulers', 'agri', 'Cane transport', 'chemelil', 'Kopere (placeholder)', 'Tractor-trailer cane haulage from farm to factory weighbridge.', 'Cane haulage:450:per tonne;Loading crew:1500:per trip', 'Daily 5am–7pm'],
  ['Ombeyi Rice Millers', 'agri', 'Rice milling', 'ombeyi', 'Ombeyi Centre', 'Paddy milling, grading and packaging for small rice farmers.', 'Milling:8:per kg;Grading:3:per kg;Packaging 2kg bag:20', 'Mon–Sat 8am–5pm'],
  ['Ombeyi Paddy Inputs Store', 'agri', 'Input suppliers', 'ombeyi', 'Ombeyi North (placeholder)', 'Rice seed, urea, and irrigation hoses.', 'Rice seed 5kg:900;Urea 50kg:3100;Hose pipe 30m:2800', STD],
  ['Koru Dairy & Agro Supplies', 'agri', 'Agro-vets', 'muhoroni-koru', 'Koru', 'Dairy feeds, AI services and veterinary drugs for the Koru highlands.', 'Artificial insemination:1500;Mineral lick 5kg:450;Dewormer:300', STD],
  ['Masogo Farm Machinery Hire', 'agri', 'Tractor/plough hire', 'masogo-nyangoma', 'Masogo', 'Tractor, disc plough and maize sheller hire.', 'Ploughing:4200:per acre;Maize shelling:60:per bag', 'Daily 6am–6pm'],

  // Retail & trade
  ['Muhoroni Mega Mart', 'retail', 'Supermarkets', 'muhoroni-koru', 'Muhoroni Town', 'Groceries, household goods and fresh produce. M-Pesa accepted.', 'Unga 2kg:180;Sugar 1kg:160;Cooking oil 1L:330;Rice 2kg:300', 'Daily 7am–9pm'],
  ['Chemelil Family Supermarket', 'retail', 'Supermarkets', 'chemelil', 'Chemelil Town', 'Neighbourhood supermarket near the factory gate.', 'Unga 2kg:185;Bread 400g:65;Milk 500ml:60', 'Daily 7am–9pm'],
  ['Koru Hardware & Building Centre', 'retail', 'Hardware stores', 'muhoroni-koru', 'Koru', 'Cement, iron sheets, timber and plumbing fittings. Delivery within 10km.', 'Cement 50kg:820;Iron sheet 3m:1150;Nails 1kg:250;Local delivery:500', STD],
  ['Miwani Hardware Stores', 'retail', 'Hardware stores', 'miwani', 'Miwani Town', 'Building materials and tools at wholesale prices.', 'Cement 50kg:810;Wheelbarrow:5500;Paint 4L:2400', STD],
  ["Nyang'oma Tailoring & Boutique", 'retail', 'Boutiques/tailors', 'masogo-nyangoma', "Nyang'oma", 'School uniforms, dresses and alterations. Quick turnaround.', 'School uniform set:1800;Dress tailoring:1200;Alteration:200', STD],
  ['Muhoroni Style Boutique', 'retail', 'Boutiques/tailors', 'muhoroni-koru', 'Muhoroni Town', 'Ladies and gents fashion, shoes and bags.', 'Ladies dress:1500;Men shirt:900;Shoes:2200', STD],
  ['Chemelil Electronics & Phones', 'retail', 'Electronics', 'chemelil', 'Chemelil Town', 'Phones, accessories, TVs and phone repairs.', 'Smartphone (entry):8500;Screen replacement:2500;Phone charger:400', STD],
  ['Ombeyi General Wholesalers', 'retail', 'Wholesale', 'ombeyi', 'Ombeyi Centre', 'Wholesale foodstuffs and soap for shops and kiosks.', 'Sugar 50kg bale:7600;Soap carton:1450;Unga bale 12x2kg:2050', 'Mon–Sat 7am–7pm'],

  // Transport
  ['Muhoroni Stage Boda Riders Group', 'transport', 'Boda boda stages', 'muhoroni-koru', 'Muhoroni Town', 'Registered riders with helmets for passengers. Parcels too.', 'Town trip:50;To Koru:250;Parcel delivery:150', 'Daily 5am–10pm'],
  ['Chemelil Junction Boda Stage', 'transport', 'Boda boda stages', 'chemelil', 'Chemelil Town', 'Riders at Chemelil junction. Call ahead for night trips.', 'Town trip:50;To Muhoroni:300;To Miwani:250', 'Daily 5am–10pm'],
  ['Muhoroni Express Matatu SACCO', 'transport', 'Matatu SACCOs', 'muhoroni-koru', 'Muhoroni Town', 'Daily matatus to Kisumu, Kericho and Awasi.', 'Muhoroni–Kisumu:250;Muhoroni–Kericho:300;Parcel:200', 'Daily 5am–8pm'],
  ['Miwani Line Shuttles SACCO', 'transport', 'Matatu SACCOs', 'miwani', 'Miwani Town', 'Shuttles Miwani–Kisumu every 30 minutes.', 'Miwani–Kisumu:150;Miwani–Ahero:100', 'Daily 5:30am–8pm'],
  ['Koru Cargo Movers', 'transport', 'Cargo trucks', 'muhoroni-koru', 'Koru', '3-tonne and 7-tonne trucks for produce and house moves.', '3-tonne local:5000:per trip;7-tonne to Kisumu:15000:per trip;House move:8000', 'Daily 6am–8pm'],
  ['Masogo Auto Garage', 'transport', 'Garages/mechanics', 'masogo-nyangoma', 'Masogo', 'Motorbike and small vehicle repairs, tyre fitting.', 'Motorbike service:800;Car service:3500;Puncture repair:200', STD],
  ['Chemelil Motor Works', 'transport', 'Garages/mechanics', 'chemelil', 'Chemelil Town', 'Tractor and truck mechanics, welding and spares.', 'Tractor service:6000;Brake repair:2500;Diagnostics:1000', STD],

  // Hospitality
  ['Sugarbelt Lodge Muhoroni', 'hospitality', 'Hotels & lodges', 'muhoroni-koru', 'Muhoroni Town', 'Clean self-contained rooms, restaurant and conference hall.', 'Single room:1800:per night;Double room:2500:per night;Conference hall:8000:per day', 'Open 24 hours'],
  ['Koru Highlands Guest House', 'hospitality', 'Hotels & lodges', 'muhoroni-koru', 'Koru', 'Quiet guest house with breakfast included.', 'Room + breakfast:2200:per night;Lunch:400', 'Open 24 hours'],
  ['Mama Fish Eatery Miwani', 'hospitality', 'Local eateries', 'miwani', 'Miwani Town', 'Fresh tilapia, ugali and sukuma. Local favourite.', 'Fish & ugali:450;Chicken & chapati:400;Tea & mandazi:60', 'Daily 7am–10pm'],
  ['Chemelil Corner Café', 'hospitality', 'Local eateries', 'chemelil', 'Chemelil Town', 'Breakfast, lunch and takeaway near the factory.', 'Breakfast set:200;Rice & beans:150;Chips:120', 'Daily 6am–9pm'],
  ['Ombeyi Village Kitchen', 'hospitality', 'Local eateries', 'ombeyi', 'Ombeyi Centre', 'Home-style Luo dishes and pilau.', 'Pilau:250;Omena & ugali:200;Fresh juice:80', 'Daily 7am–8pm'],
  ['Lakeside Outside Catering', 'hospitality', 'Outside catering', 'masogo-nyangoma', 'Masogo', 'Catering for weddings, funerals and fundraisers.', 'Catering per guest:350;Cooks & servers:6000:per event', 'By booking'],
  ['Muhoroni Tents, Chairs & PA', 'hospitality', 'Tents/chairs/PA hire', 'muhoroni-koru', 'Muhoroni Town', 'Tents, plastic chairs and PA systems for events.', '100-seat tent:6000;Chair:15:per chair;PA system:5000:per day', 'Daily 7am–7pm'],

  // Construction & artisans
  ['Koru Plumbing Works', 'construction', 'Plumbers', 'muhoroni-koru', 'Koru', 'Water tank installation, pipework and repairs.', 'Tank installation:3500;Leak repair:800;Toilet installation:2500', STD],
  ['Miwani Quick Plumbers', 'construction', 'Plumbers', 'miwani', 'Kibigori', 'Emergency plumbing and borehole pump fitting.', 'Callout:500;Pump fitting:4000;Pipe extension:1200', 'Daily 7am–8pm'],
  ['Chemelil Power Electricals', 'construction', 'Electricians', 'chemelil', 'Chemelil Town', 'House wiring, KPLC applications and repairs.', 'House wiring (3 rooms):15000;Socket installation:500;Fault finding:1000', STD],
  ['Masogo Stone Masons Group', 'construction', 'Masons', 'masogo-nyangoma', 'Masogo', 'Foundations, walling and plastering crews.', 'Walling:600:per sq m;Plastering:250:per sq m;Foundation (per room):12000', 'Mon–Sat 7am–5pm'],
  ['Muhoroni Metal & Welding', 'construction', 'Welders', 'muhoroni-koru', 'Muhoroni Town', 'Gates, window grills, carts and repairs.', 'Steel gate:28000;Window grill:2500;Cart repair:1500', STD],
  ['SunBright Solar Muhoroni', 'construction', 'Solar technicians', 'muhoroni-koru', 'Muhoroni Town', 'Home solar kits, installation and maintenance.', 'Solar home kit:18000;Installation:2500;Battery check:500', STD],
  ['Ombeyi Solar & Electric', 'construction', 'Solar technicians', 'ombeyi', 'Ombeyi Centre', 'Solar water pumps for irrigation and home lighting.', 'Solar pump install:35000;Lighting kit:9500', STD],

  // Finance & professional
  ['Sugarbelt Farmers SACCO', 'finance', 'SACCOs', 'chemelil', 'Chemelil Town', 'Savings and loans for cane farmers and traders.', 'Membership fee:1000;Share capital minimum:5000;Loan processing:500', 'Mon–Fri 8am–5pm'],
  ['Muhoroni M-Pesa & Bank Agent', 'finance', 'M-Pesa/bank agents', 'muhoroni-koru', 'Muhoroni Town', 'M-Pesa, Equity, KCB and Co-op agent services.', 'Cash deposit:0;Withdrawal:0', 'Daily 7am–9pm'],
  ['Miwani Mobile Money Point', 'finance', 'M-Pesa/bank agents', 'miwani', 'Miwani Town', 'M-Pesa and Airtel Money agent with float all day.', 'Cash deposit:0;Withdrawal:0', 'Daily 7am–8pm'],
  ['Koru Cyber & Printing', 'finance', 'Cyber cafes', 'muhoroni-koru', 'Koru', 'Printing, KRA, eCitizen, HELB and KUCCPS services.', 'Printing:10:per page;KRA PIN registration:200;eCitizen service:150;Lamination:50', STD],
  ['Chemelil Digital Hub', 'finance', 'Cyber cafes', 'chemelil', 'Chemelil Town', 'Internet, photocopy and online applications.', 'Internet:2:per minute;Photocopy:5:per page;CV typing:300', STD],
  ['Muhoroni Tax & Books Consultants', 'finance', 'Accountants', 'muhoroni-koru', 'Muhoroni Town', 'Bookkeeping, KRA returns and business registration.', 'Individual KRA return:500;Business registration:2500;Monthly bookkeeping:4000', 'Mon–Fri 8am–5pm'],

  // Health & personal care
  ['Koru Family Medical Clinic', 'health-private', 'Private clinics', 'muhoroni-koru', 'Koru', 'Outpatient care, lab tests and maternal care. SHA accepted.', 'Consultation:300;Malaria test:200;Full blood count:600', 'Daily 7am–9pm'],
  ['Chemelil Care Nursing Home', 'health-private', 'Private clinics', 'chemelil', 'Chemelil Town', 'Outpatient, minor surgery and antenatal clinic.', 'Consultation:400;Antenatal visit:500;Wound dressing:300', 'Open 24 hours'],
  ['Muhoroni Wellness Chemist', 'health-private', 'Chemists/pharmacies', 'muhoroni-koru', 'Muhoroni Town', 'Licensed pharmacy with blood pressure checks.', 'BP check:50;Blood sugar test:150;Pain relief pack:100', 'Daily 7am–10pm'],
  ['Miwani Pharmacy', 'health-private', 'Chemists/pharmacies', 'miwani', 'Miwani Town', 'Prescription and over-the-counter medicines.', 'BP check:50;Pregnancy test:150', 'Daily 7am–9pm'],
  ['Glow Beauty Salon Chemelil', 'health-private', 'Salons', 'chemelil', 'Chemelil Town', 'Braiding, weaving, manicure and pedicure.', 'Braids:1500;Weave fixing:800;Manicure:400', 'Daily 8am–8pm'],
  ['Masogo Classic Barbers', 'health-private', 'Barbershops', 'masogo-nyangoma', 'Masogo', 'Clean cuts, shaves and kids haircuts.', 'Haircut:100;Kids haircut:70;Shave:50', 'Daily 8am–9pm'],
  ['Ombeyi Unisex Salon', 'health-private', 'Salons', 'ombeyi', 'Ombeyi Centre', 'Hair, nails and barbering for all.', 'Haircut:100;Braids:1200;Manicure:300', 'Daily 8am–8pm'],
]

// Public facilities: example names, details to be verified before launch.
// [name, category, subCategory, ward, subLocation, description, services, hours]
const FACILITIES = [
  ['Muhoroni Deputy County Commissioner (DCC) Office', 'admin', 'DCC office', 'muhoroni-koru', 'Muhoroni Town', 'National Government administration for Muhoroni Sub-County.', 'Security matters;Permits & letters;Public complaints', 'Mon–Fri 8am–5pm'],
  ['Muhoroni Sub-County Administrator Office', 'admin', 'Ward Admin offices', 'muhoroni-koru', 'Muhoroni Town', 'County Government of Kisumu sub-county office.', 'County services;Bursary enquiries;Development projects', 'Mon–Fri 8am–5pm'],
  ["Miwani Chief's Camp", 'admin', "Chiefs/Assistant Chiefs' camps", 'miwani', 'Miwani Town', 'Location chief and assistant chiefs.', 'Introduction letters;ID application support;Dispute resolution', 'Mon–Fri 8am–5pm'],
  ["Chemelil Chief's Camp", 'admin', "Chiefs/Assistant Chiefs' camps", 'chemelil', 'Chemelil Town', 'Location chief and assistant chiefs.', 'Introduction letters;Burial permits support;Dispute resolution', 'Mon–Fri 8am–5pm'],
  ["Ombeyi Chief's Camp", 'admin', "Chiefs/Assistant Chiefs' camps", 'ombeyi', 'Ombeyi Centre', 'Location chief and assistant chiefs.', 'Introduction letters;Dispute resolution', 'Mon–Fri 8am–5pm'],
  ['Masogo Ward Administrator Office', 'admin', 'Ward Admin offices', 'masogo-nyangoma', 'Masogo', 'County ward administration.', 'Bursary forms;Ward development fund', 'Mon–Fri 8am–5pm'],
  ['Muhoroni County Hospital', 'health-public', 'Hospitals', 'muhoroni-koru', 'Muhoroni Town', 'Sub-county referral hospital: outpatient, inpatient, maternity, lab and pharmacy.', 'Outpatient;Maternity;Laboratory;Pharmacy;Ambulance', 'Open 24 hours'],
  ['Chemelil Health Centre', 'health-public', 'Health centres', 'chemelil', 'Chemelil Town', 'Public health centre with maternity and immunisation.', 'Outpatient;Immunisation;Maternity;HIV testing', 'Daily 8am–5pm (emergencies 24h)'],
  ['Miwani Dispensary', 'health-public', 'Dispensaries', 'miwani', 'Miwani Town', 'Primary care dispensary.', 'Outpatient;Immunisation;Family planning', 'Mon–Fri 8am–5pm'],
  ['Ombeyi Dispensary', 'health-public', 'Dispensaries', 'ombeyi', 'Ombeyi Centre', 'Primary care dispensary.', 'Outpatient;Malaria testing;Immunisation', 'Mon–Fri 8am–5pm'],
  ['Koru Dispensary', 'health-public', 'Dispensaries', 'muhoroni-koru', 'Koru', 'Primary care dispensary.', 'Outpatient;Antenatal;Immunisation', 'Mon–Fri 8am–5pm'],
  ['Muhoroni Primary School', 'education', 'Primary schools', 'muhoroni-koru', 'Muhoroni Town', 'Public primary & junior school.', 'Grades 1–9;School feeding', 'Mon–Fri 7am–4pm'],
  ['Chemelil Primary School', 'education', 'Primary schools', 'chemelil', 'Chemelil Town', 'Public primary & junior school.', 'Grades 1–9', 'Mon–Fri 7am–4pm'],
  ['Miwani Secondary School', 'education', 'Secondary schools', 'miwani', 'Miwani Town', 'Public mixed day secondary school.', 'Senior school;Science labs', 'Mon–Fri 7am–5pm'],
  ['Koru Secondary School', 'education', 'Secondary schools', 'muhoroni-koru', 'Koru', 'Public secondary school.', 'Senior school;Boarding', 'Mon–Fri 7am–5pm'],
  ['Muhoroni Vocational Training Centre', 'education', 'Polytechnics/TVETs', 'muhoroni-koru', 'Muhoroni Town', 'Courses in tailoring, masonry, electrical, motor vehicle mechanics and ICT.', 'Tailoring;Masonry;Electrical installation;Motor vehicle mechanics;ICT', 'Mon–Fri 8am–5pm'],
  ['Muhoroni Police Station', 'security', 'Police stations', 'muhoroni-koru', 'Muhoroni Town', 'Report crime, P3 forms, police abstracts.', 'Report a crime;Police abstract;P3 forms;Emergency 999 / 112', 'Open 24 hours'],
  ['Chemelil Police Post', 'security', 'Patrol bases', 'chemelil', 'Chemelil Town', 'Police post serving Chemelil.', 'Report a crime;Patrols', 'Open 24 hours'],
  ['Miwani Police Patrol Base', 'security', 'Patrol bases', 'miwani', 'Miwani Town', 'Patrol base serving Miwani ward.', 'Report a crime;Patrols', 'Open 24 hours'],
  ['Muhoroni Law Courts', 'security', 'Law courts', 'muhoroni-koru', 'Muhoroni Town', "Magistrate's court for Muhoroni.", 'Court registry;Small claims;Bail & bond enquiries', 'Mon–Fri 8am–5pm'],
  ['Muhoroni Water Supply Kiosk', 'utilities', 'Water kiosks/supply', 'muhoroni-koru', 'Muhoroni Town', 'Community water kiosk.', 'Water 20L jerrican:5', 'Daily 6am–7pm'],
  ['Ombeyi Community Water Scheme', 'utilities', 'Water kiosks/supply', 'ombeyi', 'Ombeyi Centre', 'Piped water scheme. New connections at the office.', 'Water 20L jerrican:5;New connection:3500', 'Mon–Sat 7am–6pm'],
  ['Muhoroni Open-Air Market', 'utilities', 'Public markets', 'muhoroni-koru', 'Muhoroni Town', 'Main market. Big market days Tuesday and Friday.', 'Market stall fee:50:per day', 'Daily 6am–6pm'],
  ['Chemelil Market', 'utilities', 'Public markets', 'chemelil', 'Chemelil Town', 'Fresh produce and livestock market.', 'Market stall fee:50:per day', 'Daily 6am–6pm'],
  ['Masogo Cattle Dip', 'utilities', 'Cattle dips', 'masogo-nyangoma', 'Masogo', 'Community cattle dip.', 'Dipping:20:per animal', 'Tue & Fri 7am–12pm'],
  ['Koru Cattle Dip', 'utilities', 'Cattle dips', 'muhoroni-koru', 'Koru', 'Community cattle dip.', 'Dipping:20:per animal', 'Wed & Sat 7am–12pm'],
  ['Muhoroni Public Service Desk (Huduma)', 'utilities', 'Huduma/public service desks', 'muhoroni-koru', 'Muhoroni Town', 'Help with ID, NHIF/SHA, NSSF, KRA and eCitizen services.', 'ID replacement support;SHA registration;KRA services;Good conduct applications', 'Mon–Fri 8am–5pm'],
  ['Kenya Power Muhoroni Sub-Office', 'utilities', 'Kenya Power offices', 'muhoroni-koru', 'Muhoroni Town', 'New connections, token issues and outage reports.', 'New connection application;Token problems;Report outage', 'Mon–Fri 8am–5pm'],
]

const FIRST = ['Achieng', 'Otieno', 'Akinyi', 'Ouma', 'Atieno', 'Odhiambo', 'Awino', 'Onyango', 'Adhiambo', 'Okoth', 'Chebet', 'Kiprono', 'Wanjiru', 'Mwangi', 'Nekesa', 'Wafula']
const SURN = ['(sample)']
const fakeName = () => `${pick(FIRST)} ${pick(SURN)}`

const REVIEW_TEXT = [
  'Good service and fair prices. Will come back.',
  'They were on time and the work was neat.',
  'Friendly staff, a bit slow on market days.',
  'Very helpful, explained everything clearly.',
  'Price was okay but I had to wait long.',
  'Excellent! Recommended to my neighbours.',
  'Reliable. Have used them for two seasons now.',
  'Average service, could improve communication.',
]

function buildListing(row, i, type) {
  const [name, category, subCategory, ward, subLocation, description, offerStr, hours] = row
  const id = `${type === 'business' ? 'b' : 'f'}-${String(i + 1).padStart(3, '0')}`
  const location = near(ward)
  const offers = type === 'business'
    ? offerings(offerStr)
    : offerStr.split(';').map((p) => {
        const [n, price, unit] = p.split(':')
        return { name: n, price: price ? Number(price) : null, unit: unit || '' }
      })
  const verifiedRefs = type === 'business' ? Math.floor(rand() * 5) : 0
  return {
    id,
    type, // 'business' | 'facility'
    sample: true,
    name,
    category,
    subCategory,
    countyId: 'kisumu',
    subCountyId: 'muhoroni',
    wardId: ward,
    subLocation,
    description,
    offerings: offers,
    hours,
    phone: type === 'business' ? fakePhone() : '',
    whatsapp: type === 'business' ? null : null, // falls back to phone
    location,
    ownerName: type === 'business' ? fakeName() : '',
    status: 'approved', // pending | approved | rejected
    verified: type === 'facility' || rand() > 0.35,
    references: Array.from({ length: verifiedRefs + Math.floor(rand() * 2) }, (_, k) => ({
      id: `${id}-ref-${k}`,
      clientName: fakeName(),
      clientPhone: fakePhone(),
      workDone: offers[k % offers.length]?.name || 'Service',
      verified: k < verifiedRefs,
    })),
    portfolio: [], // up to 6 { url, caption }
    createdBy: type === 'business' ? pick(['AG-MIW01', 'AG-CHE01', 'AG-MUH01', 'admin']) : 'admin',
    createdAt: new Date(2026, 10, 1 + Math.floor(rand() * 40)).toISOString(),
    pin: type === 'business' ? '123456' : null, // demo login PIN for business owners
  }
}

export function buildSeed() {
  const listings = [
    ...BUSINESSES.map((r, i) => buildListing(r, i, 'business')),
    ...FACILITIES.map((r, i) => buildListing(r, i, 'facility')),
  ]

  const reviews = []
  let rc = 1
  for (const l of listings) {
    const n = l.type === 'business' ? Math.floor(rand() * 6) : Math.floor(rand() * 3)
    for (let k = 0; k < n; k++) {
      reviews.push({
        id: `r-${rc++}`,
        listingId: l.id,
        residentId: `res-sample-${1 + Math.floor(rand() * 40)}`,
        residentName: fakeName(),
        rating: Math.max(2, Math.min(5, Math.round(2.6 + rand() * 2.6))),
        service: pick(l.offerings)?.name || '',
        text: pick(REVIEW_TEXT),
        photos: [],
        status: 'published', // published | hidden
        moderated: rand() > 0.3,
        createdAt: new Date(2026, 10, 10 + Math.floor(rand() * 30)).toISOString(),
        sample: true,
      })
    }
  }

  const agents = [
    { id: 'ag-1', code: 'AG-MIW01', name: 'Field Agent Miwani (sample)', phone: '0700000901', wardIds: ['miwani', 'ombeyi'], pin: '1111', active: true },
    { id: 'ag-2', code: 'AG-CHE01', name: 'Field Agent Chemelil (sample)', phone: '0700000902', wardIds: ['chemelil'], pin: '2222', active: true },
    { id: 'ag-3', code: 'AG-MUH01', name: 'Field Agent Muhoroni (sample)', phone: '0700000903', wardIds: ['muhoroni-koru', 'masogo-nyangoma'], pin: '3333', active: true },
  ]

  // Sample residents so the 1,000-member counter shows realistic progress
  const wardIds = WARDS.map((w) => w.id)
  const residents = Array.from({ length: 237 }, (_, k) => ({
    id: `res-sample-${k + 1}`,
    name: fakeName(),
    phone: `07001${String(k).padStart(5, '0')}`,
    wardId: pick(wardIds),
    subLocation: '',
    ref: pick(['AG-MIW01', 'AG-CHE01', 'AG-MUH01', 'direct']),
    consent: { given: true, version: '1.0', at: new Date(2026, 10, 1 + Math.floor(rand() * 40)).toISOString() },
    subscription: { status: 'free', paidUntil: null },
    createdAt: new Date(2026, 10, 1 + Math.floor(rand() * 40)).toISOString(),
    sample: true,
  }))

  return {
    version: 3,
    listings,
    reviews,
    agents,
    residents,
    favorites: {}, // residentId -> [listingId]
    wards: WARDS.map((w) => ({ ...w, subLocations: [...w.subLocations] })),
    countyStatus: { kisumu: 'active', siaya: 'coming_soon', migori: 'coming_soon', 'homa-bay': 'coming_soon' },
    settings: {
      memberTarget: 1000,
      monetizationOn: false,
      subscriptionPriceKES: 100,
      paymentProvider: 'mpesa', // mpesa | paystack | intasend
      webhookUrl: '/api/payments/webhook',
      adminPin: '000000',
    },
  }
}
