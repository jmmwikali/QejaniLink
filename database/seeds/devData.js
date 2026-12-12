'use strict';
/**
 * Static content for the demo dataset: people, businesses and listings. All fictional.
 * Edit names, prices or join dates here; dev.js turns this into rows and generates the activity history.
 *
 * Emails use the reserved example.com domain so password-reset mail can never reach a real person.
 * Phones use the 0199 range (valid Kenyan format, not assigned to a network as far as we know) so the
 * public Call / WhatsApp buttons don't point at strangers.
 */
const ADMIN = { email: 'admin@qejanilink.com', name: 'QejaniLink Admin', joined: '2026-10-12' };

// [full name, joined (2026), how active: 3 = regular, 2 = occasional, 1 = once or twice, 0 = just signed up]
const CUSTOMERS = [
  ['Wanjiku Kamau', '10-12', 3], ['Dennis Ochieng', '10-12', 3], ['Faith Chebet', '10-13', 3], ['Brian Mutua', '10-14', 2],
  ['Sharon Atieno', '10-15', 3], ['Kelvin Njoroge', '10-17', 2], ['Mercy Wambui', '10-19', 2], ['Ian Kiprotich', '10-22', 1],
  ['Joy Nekesa', '10-24', 3], ['Samuel Kariuki', '10-27', 2], ['Aisha Mohamed', '10-29', 2], ['Victor Omondi', '11-01', 1],
  ['Cynthia Muthoni', '11-03', 2], ['Elvis Wekesa', '11-06', 1], ['Naomi Jepkorir', '11-09', 2], ['Collins Barasa', '11-12', 1],
  ['Purity Nyambura', '11-15', 2], ['Abdi Hassan', '11-18', 1], ['Linet Akinyi', '11-21', 2], ['George Maina', '11-25', 1],
  ['Tracy Mwende', '11-28', 1], ['Felix Kimani', '12-02', 1], ['Ruth Kerubo', '12-05', 1], ['Allan Juma', '12-09', 0], ['Neema Kazungu', '12-11', 0],
];

const fixed = (n) => ({ pricing: 'FIXED', min: n });
const from = (n) => ({ pricing: 'STARTING', min: n });
const range = (a, b) => ({ pricing: 'RANGE', min: a, max: b });
const quote = { pricing: 'QUOTE' };
const appt = (title, price, slot, description, options = [], extra = {}) => ({ method: 'APPOINTMENT', title, ...price, slot, description, options, ...extra });
const req = (title, price, description, options = [], extra = {}) => ({ method: 'SERVICE_REQUEST', title, ...price, description, options, ...extra });
// variants: [label, size, colour, price override, stock (null = made to order / not tracked)]
const prod = (title, price, description, variants = [], extra = {}) => ({ method: 'PRODUCT_ORDER', title, ...price, description, variants, fulfil: ['PICKUP', 'DELIVERY'], ...extra });
const opts = (group, list, qty = false) => list.map(([name, price]) => ({ group, name, price, qty }));

/**
 * tier: popular | steady | light | enquiry (messages but nothing completed yet) | new (little or no activity)
 * closed: weekdays off (0 = Sunday)
 */
const BUSINESSES = [
  { owner: 'Esther Njeri', joined: '10-12', tier: 'popular', status: 'VERIFIED', featured: true,
    name: 'Kucha Lounge', cat: 'Nails & Beauty', sub: 'Nail technician', loc: 'Kahawa Wendani, 2nd floor above the M-Pesa shop', hours: ['09:00', '19:00'], closed: [0],
    desc: 'Gel, acrylics and hand-painted nail art in a small, calm studio five minutes from campus. Bring a reference photo or let me freestyle.',
    listings: [
      appt('Gel manicure', fixed(800), 60, 'Shaping, cuticle care and a gel colour that lasts about three weeks.', opts('Finish', [['Plain colour', 800], ['French tips', 1000], ['With nail art', 1200]])),
      appt('Acrylic full set', from(1800), 120, 'Full acrylic set in your preferred length and shape.', opts('Length', [['Short', 1800], ['Medium', 2200], ['Long', 2700]])),
      appt('Nail extensions (gel builder)', fixed(2000), 120, 'Lightweight builder-gel extensions for a natural look.'),
      appt('Custom nail art', from(500), 60, 'Florals, chrome, 3D charms and line work on an existing set.'),
      appt('Nail repair', fixed(200), 30, 'Fix a chipped, cracked or lifted nail. Price is per nail.'),
    ] },
  { owner: 'Stacy Adhiambo', joined: '11-04', tier: 'light', status: 'UNVERIFIED',
    name: 'Tips by Stacy', cat: 'Nails & Beauty', sub: 'Nail technician', loc: 'KM area, Mwihoko road hostels', hours: ['10:00', '18:00'], closed: [0, 1],
    desc: 'Budget-friendly press-ons and soak-off gel for students. I also come to your hostel on request.',
    listings: [
      appt('Soak-off gel on natural nails', fixed(500), 45, 'Quick gel colour, no extensions.'),
      prod('Custom press-on set', range(450, 900), 'Reusable press-ons made to your nail size. Includes glue and file.', [['Simple set', null, null, 450, 12], ['Detailed art set', null, null, 900, 6]]),
    ] },
  { owner: 'Beatrice Naliaka', joined: '10-13', tier: 'popular', status: 'VERIFIED', featured: true,
    name: 'Nali Braids Studio', cat: 'Hair & Braiding', sub: 'Braiding', loc: 'Kahawa Sukari, near the Baptist church', hours: ['08:00', '18:00'], closed: [0],
    desc: 'Knotless braids, cornrows and twists done neatly and on time. Braiding hair can be included or bring your own.',
    listings: [
      appt('Knotless braids', from(1500), 240, 'Medium knotless braids. Longer and smaller sizes cost more.', opts('Size', [['Medium, shoulder length', 1500], ['Medium, waist length', 2000], ['Small, waist length', 2800]])),
      appt('Cornrows', fixed(500), 90, 'Straight-back or simple patterned lines.'),
      appt('Passion twists', fixed(1800), 180, 'Soft, bouncy twists. Hair not included.'),
    ] },
  { owner: 'Vivian Moraa', joined: '11-10', tier: 'steady', status: 'PENDING',
    name: 'Crown & Coil Hair', cat: 'Hair & Braiding', sub: 'Salon', loc: 'Kahawa Wendani, Kamae junction', hours: ['09:00', '18:00'], closed: [0],
    desc: 'Natural hair care first: wash days, treatments, protective styles and wig installs without damaging your edges.',
    listings: [
      appt('Wash, treatment and blow-dry', fixed(700), 90, 'Deep-conditioning treatment suited to natural hair.'),
      appt('Wig installation', from(1000), 120, 'Glueless or lace install, styling included.', [], { sub: 'Wigs & Weaves' }),
    ] },
  { owner: 'Kevin Oduor', joined: '10-14', tier: 'popular', status: 'VERIFIED',
    name: 'Fade Republic', cat: 'Hair & Braiding', sub: 'Barber', loc: 'Stall 4, opposite KU main gate', hours: ['08:00', '20:00'], closed: [],
    desc: 'Sharp fades, line-ups and beard trims. Book a slot and skip the queue between lectures.',
    listings: [
      appt('Haircut', fixed(200), 30, 'Any style: fade, taper, buzz or afro shape-up.'),
      appt('Haircut and beard trim', fixed(300), 45, 'Full cut with beard shaping and hot towel finish.'),
      appt('Hair dye', from(500), 60, 'Black or colour tint.'),
    ] },
  { owner: 'Hassan Ali', joined: '11-19', tier: 'enquiry', status: 'UNVERIFIED',
    name: 'Kinyozi Mobile', cat: 'Hair & Braiding', sub: 'Barber', loc: 'Comes to you: Kahawa Wendani and KM hostels', hours: ['16:00', '21:00'], closed: [2],
    desc: 'Evening barber who comes to your room with clean clippers and a cape. Great for group bookings.',
    listings: [appt('Hostel haircut', fixed(300), 45, 'Haircut at your place. Please have a chair and a power socket ready.')] },
  { owner: 'Peter Mwangi', joined: '10-15', tier: 'popular', status: 'VERIFIED',
    name: 'SudsUp Laundry', cat: 'Laundry & Cleaning', sub: 'Laundry', loc: 'Pickup from all Kahawa Wendani hostels', hours: ['07:00', '19:00'], closed: [0],
    desc: 'We collect in the morning, wash, dry and fold, and bring it back the next day. Every bag is washed separately.',
    listings: [
      req('Wash, dry and fold', quote, 'Tell us what you have and where to collect it.', opts('Items', [['Shirts and tops', 50], ['Trousers and jeans', 70], ['Hoodies and jackets', 120], ['Bedsheets', 100], ['Duvet', 350]], true)),
      req('Ironing', quote, 'Pressed and returned on hangers.', opts('Items', [['Shirt', 30], ['Trousers', 40], ['Dress', 60]], true)),
      req('Sneaker cleaning', quote, 'Hand-cleaned, deodorised and air dried.', opts('Items', [['Pair of sneakers', 150]], true)),
    ] },
  { owner: 'Lilian Cherono', joined: '11-23', tier: 'light', status: 'UNVERIFIED',
    name: 'Fresh Basket Wash', cat: 'Laundry & Cleaning', sub: 'Laundry', loc: 'KM area, next to Delta hostels', hours: ['08:00', '17:00'], closed: [0],
    desc: 'Flat-rate basket laundry for students who do not want to count socks.',
    listings: [req('Basket wash', quote, 'One basket, washed and folded within 48 hours.', opts('Basket', [['Small basket', 300], ['Large basket', 500]], true))] },
  { owner: 'Daniel Kipchumba', joined: '10-30', tier: 'steady', status: 'VERIFIED',
    name: 'Tidy Crib Cleaners', cat: 'Laundry & Cleaning', sub: 'Room cleaning', loc: 'Serving Kahawa Sukari and Wendani', hours: ['08:00', '18:00'], closed: [0],
    desc: 'Bedsitter and hostel room deep cleans, especially handy before parents visit or when moving out.',
    listings: [
      req('Room deep clean', quote, 'Floors, windows, surfaces and washroom. We bring our own supplies.', opts('Room type', [['Single room', 500], ['Bedsitter', 700], ['One bedroom', 1200]])),
      req('Move-out cleaning', from(1000), 'Full clean so you get your deposit back. Price confirmed after a quick look.'),
    ] },
  { owner: 'Mark Onyango', joined: '10-18', tier: 'steady', status: 'VERIFIED',
    name: 'Pixel Savanna', cat: 'Design & Creative', sub: 'Graphic design', loc: 'Online, meetups at the KU library lawn', hours: ['09:00', '21:00'], closed: [],
    desc: 'Logos, posters and social media graphics for student clubs and campus businesses. Two free revisions on every job.',
    listings: [
      req('Logo design', from(1500), 'Three concepts, two revisions, final files in PNG and SVG.'),
      req('Event poster', fixed(500), 'Print-ready A3 poster plus a status-sized version.'),
      req('Business card design', fixed(400), 'Front and back, print-ready PDF.'),
      req('Social media graphics pack', fixed(1200), 'Six matching posts for Instagram or WhatsApp.'),
    ] },
  { owner: 'Diana Wangari', joined: '11-26', tier: 'enquiry', status: 'UNVERIFIED',
    name: 'Studio Dee Creatives', cat: 'Design & Creative', sub: 'Video editing', loc: 'Online', hours: ['10:00', '20:00'], closed: [0],
    desc: 'Short-form video editing for TikTok and Reels, plus simple motion titles.',
    listings: [req('Reel or TikTok edit', from(600), 'Up to 60 seconds with captions and music sync.')] },
  { owner: 'Eric Mutinda', joined: '10-16', tier: 'popular', status: 'VERIFIED', featured: true,
    name: 'Lens ya Mtaa', cat: 'Design & Creative', sub: 'Photography', loc: 'Shoots around KU and Northern Bypass', hours: ['08:00', '18:00'], closed: [],
    desc: 'Portraits, graduation shoots and event coverage. Edited photos delivered in three days.',
    listings: [
      appt('Portrait session', fixed(1500), 60, 'One hour, two outfits, 15 edited photos.'),
      appt('Graduation shoot', from(2500), 90, 'Solo or with family and friends.', opts('Package', [['Solo, 20 photos', 2500], ['Group, 35 photos', 4000]])),
      req('Event coverage', from(5000), 'Club events, launches and birthdays.'),
    ] },
  { owner: 'Gloria Anyango', joined: '12-01', tier: 'new', status: 'PENDING',
    name: 'Golden Hour Frames', cat: 'Design & Creative', sub: 'Photography', loc: 'Kamae and Mwiki side', hours: ['14:00', '18:00'], closed: [0, 3],
    desc: 'Relaxed outdoor shoots in the late afternoon light. New here and offering intro rates.',
    listings: [appt('Golden hour mini shoot', fixed(800), 45, '45 minutes, 8 edited photos.')] },
  { owner: 'Joseph Kamande', joined: '10-21', tier: 'steady', status: 'VERIFIED',
    name: 'Simu Clinic KU', cat: 'Tech Repair & Printing', sub: 'Phone repair', loc: 'Shop 12, Wendani shopping centre', hours: ['08:00', '19:00'], closed: [0],
    desc: 'Screens, batteries and charging ports. We tell you the price before opening the phone.',
    listings: [
      appt('Phone screen replacement', range(1800, 6500), 60, 'Price depends on the model. Same-day for common phones.'),
      appt('Battery or charging port fix', from(700), 45, 'Diagnosis included.'),
    ] },
  { owner: 'Michael Otieno', joined: '11-07', tier: 'light', status: 'REJECTED', note: 'The shop location could not be confirmed. Please add a landmark and apply again.',
    name: 'ByteFix Laptops', cat: 'Tech Repair & Printing', sub: 'Laptop repair', loc: 'Kahawa Sukari', hours: ['10:00', '18:00'], closed: [0],
    desc: 'Software installs, slow-laptop rescue, keyboard and screen swaps by a final-year IT student.',
    listings: [req('Laptop diagnosis and repair', from(500), 'Describe the problem and model. Parts are quoted separately.')] },
  { owner: 'Grace Wairimu', joined: '10-12', tier: 'popular', status: 'VERIFIED',
    name: 'PrintHub Wendani', cat: 'Tech Repair & Printing', sub: 'Printing & binding', loc: 'Wendani stage, blue door', hours: ['07:00', '21:00'], closed: [],
    desc: 'Printing, binding and lamination. Send your document and pick it up on the way to class.',
    listings: [
      req('Document printing', quote, 'Send the file on WhatsApp after placing the request.', opts('Pages', [['Black and white page', 5], ['Colour page', 20]], true)),
      req('Binding and lamination', quote, 'For reports and project copies.', opts('Finishing', [['Spiral binding', 80], ['Hard cover binding', 350], ['A4 lamination', 50]], true)),
    ] },
  { owner: 'Ann Mumbi', joined: '10-25', tier: 'steady', status: 'UNVERIFIED',
    name: 'StudyBuddy Tutors', cat: 'Tutoring & Academic Support', sub: 'Tutoring', loc: 'KU library discussion rooms or online', hours: ['09:00', '19:00'], closed: [0],
    desc: 'Peer tutoring in first and second year maths, statistics and programming, plus proofreading. We help you learn; we do not write assignments.',
    listings: [
      appt('Maths and statistics tutoring', fixed(400), 60, 'One-on-one session. Bring your past papers.'),
      appt('Intro programming tutoring', fixed(500), 60, 'Python, C or Java basics and debugging practice.'),
      req('Proofreading', from(300), 'Grammar, clarity and formatting checks on your own work.', [], { sub: 'Proofreading' }),
    ] },
  { owner: 'Brian Kiplagat', joined: '10-20', tier: 'steady', status: 'UNVERIFIED',
    name: 'Mtumba Select', cat: 'Fashion & Thrift', sub: 'Clothing', loc: 'Wendani, Saturday pop-up by the stage', hours: ['10:00', '18:00'], closed: [0],
    desc: 'Hand-picked thrift: jackets, hoodies and baggy jeans. Fresh bale every Friday, washed before listing.',
    listings: [
      prod('Vintage denim jacket', fixed(1200), 'Washed, checked and ready to wear.', [['Denim jacket', 'M', 'Blue', null, 3], ['Denim jacket', 'L', 'Blue', null, 2], ['Denim jacket', 'L', 'Black', 1400, 1]]),
      prod('Oversized hoodie', fixed(900), 'Thick thrift hoodies in good condition.', [['Hoodie', 'L', 'Grey', null, 4], ['Hoodie', 'XL', 'Maroon', null, 2]]),
      prod('Baggy jeans', range(700, 1100), 'Straight and baggy fits.', [['Jeans', '30', 'Blue', 700, 3], ['Jeans', '32', 'Blue', 900, 4], ['Jeans', '34', 'Black', 1100, 2]]),
    ] },
  { owner: 'Steve Waweru', joined: '11-02', tier: 'steady', status: 'VERIFIED',
    name: 'SoleMates Kicks', cat: 'Fashion & Thrift', sub: 'Shoes & sneakers', loc: 'Kahawa Wendani, meetup at KU main gate', hours: ['11:00', '18:00'], closed: [0],
    desc: 'Clean pre-loved and new sneakers. Try them on before you pay.',
    listings: [
      prod('Classic white sneakers', fixed(1800), 'Goes with everything.', [['White sneakers', '39', 'White', null, 2], ['White sneakers', '41', 'White', null, 3], ['White sneakers', '43', 'White', null, 1]]),
      prod('Retro runners', range(2000, 3200), 'Assorted colourways.', [['Runners', '40', 'Grey', 2000, 2], ['Runners', '42', 'Green', 2600, 1], ['Runners', '44', 'Black', 3200, 1]]),
    ] },
  { owner: 'Irene Chepkemoi', joined: '11-14', tier: 'light', status: 'UNVERIFIED',
    name: 'Shanga & Co', cat: 'Handmade & Crafts', sub: 'Gifts', loc: 'Kahawa Sukari, delivery to campus', hours: ['09:00', '17:00'], closed: [0],
    desc: 'Handmade beaded bracelets, waist beads and small gift boxes. Custom colours welcome.',
    listings: [
      prod('Beaded bracelet', fixed(150), 'Made by hand, adjustable.', [['Kenya colours', null, null, null, 15], ['Earth tones', null, null, null, 10]]),
      prod('Gift box', range(800, 1500), 'Bracelets, a card and sweets, packed to order.', [['Small box', null, null, 800, null], ['Big box', null, null, 1500, null]]),
    ] },
  { owner: 'Sylvia Achieng', joined: '10-23', tier: 'steady', status: 'VERIFIED', featured: true,
    name: 'Glow Cabinet', cat: 'Beauty Products', sub: 'Skincare', loc: 'KM area, hostel delivery', hours: ['09:00', '19:00'], closed: [],
    desc: 'Everyday skincare and body care for students, with honest advice and no miracle promises.',
    listings: [
      prod('Sunscreen SPF 50', fixed(950), 'Lightweight, no white cast.', [['50 ml', '50ml', null, null, 14]]),
      prod('Shea body butter', range(350, 600), 'Whipped shea, unscented or vanilla.', [['150 g', '150g', null, 350, 9], ['300 g', '300g', null, 600, 6]], { sub: 'Skincare' }),
      prod('Body mist', fixed(450), 'Light everyday scents.', [['Vanilla', null, null, null, 7], ['Coconut', null, null, null, 5]], { sub: 'Fragrance' }),
    ] },
  { owner: 'Nancy Kwamboka', joined: '10-17', tier: 'popular', status: 'VERIFIED',
    name: "Mama Nia's Bakes", cat: 'Food & Snacks', sub: 'Baked goods', loc: 'Kahawa Wendani, delivery after 4pm', hours: ['08:00', '19:00'], closed: [0],
    desc: 'Small-batch mandazi, cupcakes and birthday cakes baked the same day. Order cakes two days ahead.',
    listings: [
      prod('Mandazi pack', range(100, 200), 'Soft, not too sweet.', [['Pack of 6', null, null, 100, null], ['Pack of 12', null, null, 200, null]]),
      prod('Cupcake box', fixed(500), 'Six cupcakes with buttercream.', [['Vanilla', null, null, null, null], ['Chocolate', null, null, null, null]]),
      prod('Birthday cake', range(1200, 2500), 'Tell us the message in the order note.', [['1 kg', '1kg', null, 1200, null], ['2 kg', '2kg', null, 2500, null]]),
    ] },
  { owner: 'James Muriuki', joined: '12-04', tier: 'new', status: 'UNVERIFIED',
    name: 'Chill Spot Juices', cat: 'Food & Snacks', sub: 'Drinks', loc: 'Mwihoko road kiosk', hours: ['10:00', '18:00'], closed: [0],
    desc: 'Fresh passion, mango and sugarcane juice with no added colour.',
    listings: [prod('Fresh juice (500 ml)', fixed(100), 'Blended when you order.', [['Passion', '500ml', null, null, null], ['Mango', '500ml', null, null, null]])] },
  { owner: 'Ahmed Noor', joined: '10-28', tier: 'steady', status: 'UNVERIFIED',
    name: 'Chaji Point', cat: 'Phone Accessories', sub: 'Chargers & cables', loc: 'Stall beside Wendani police post', hours: ['08:00', '20:00'], closed: [],
    desc: 'Chargers, cables, earphones and power banks, tested in front of you with a one-week swap warranty.',
    listings: [
      prod('Fast charger and cable', fixed(650), '20 W charger with cable.', [['Type-C', null, null, null, 10], ['Lightning', null, null, null, 5]]),
      prod('Wireless earbuds', fixed(1500), 'Around four hours per charge.', [['Black', null, 'Black', null, 6], ['White', null, 'White', null, 4]]),
      prod('Power bank 10,000 mAh', fixed(1700), 'For blackout days.', [['10,000 mAh', null, null, null, 7]]),
    ] },
  { owner: 'Caroline Nduta', joined: '11-30', tier: 'enquiry', status: 'PENDING',
    name: 'Case Kali', cat: 'Phone Accessories', sub: 'Cases & stickers', loc: 'Online, pickup at KU main gate', hours: ['10:00', '17:00'], closed: [0],
    desc: 'Printed phone cases and laptop stickers, including custom designs.',
    listings: [prod('Custom printed phone case', fixed(700), 'Send your photo in the order note with your phone model.', [], { fulfil: ['PICKUP'] })] },
];

module.exports = { ADMIN, CUSTOMERS, BUSINESSES };
