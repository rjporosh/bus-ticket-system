export const en = {
  brand: "Bus Ticketing",
  nav: { trips: "Find a bus", tickets: "My tickets", admin: "Admin", signIn: "Sign in", signOut: "Sign out", register: "Create account" },
  home: {
    headline: "Pick a seat. We hold it for you.",
    from: "From", to: "To", date: "Travel date", search: "Show buses",
    anywhere: "Any station",
    liveTitle: "Just booked", liveEmpty: "Seats sold right now appear here as they happen.",
    departures: "Leaving today", noDepartures: "No buses left today. Try tomorrow.",
    seatsLeft: "{n} seats left", soldOut: "Sold out",
  },
  trips: { title: "Buses on {date}", none: "No buses match. Change the date or stations.", select: "Choose seats", departs: "Departs", arrives: "Arrives", fare: "Fare per seat" },
  seats: { available: "Free", yours: "Yours", sold: "Taken", unavailable: "Out of service", driver: "Driver", front: "Front of bus", updated: "Seat {n} was just taken", freed: "Seat {n} is free again", pick: "Tap a seat to select it" },
  book: {
    passengers: "Passenger details", name: "Full name", mobile: "Mobile number", gender: "Gender", age: "Age", nid: "NID or passport (optional)", email: "Email for the confirmation (optional)",
    male: "Male", female: "Female", other: "Other", payment: "Payment", cash: "Cash", card: "Card", mobileBanking: "Mobile banking",
    total: "Total", confirm: "Book {n} seats", booking: "Booking…", done: "Booked. Your ticket is ready.", selectFirst: "Select at least one seat", viewTicket: "View ticket",
    seatLine: "Seat {n}",
  },
  tickets: { title: "My tickets", empty: "You have not booked yet. Your tickets will show here.", sold: "Valid", cancelled: "Cancelled", print: "Print ticket", cancel: "Cancel ticket", reason: "Reason for cancelling", confirmCancel: "Cancel this ticket", keep: "Keep it", live: "Live" },
  auth: {
    signInTitle: "Welcome back", registerTitle: "Create your account", username: "Username or email", password: "Password", fullName: "Full name", email: "Email", phone: "Mobile number",
    signIn: "Sign in", register: "Create account", noAccount: "New here?", haveAccount: "Already have an account?",
  },
  admin: {
    dashboard: "Today", buses: "Fleet", counter: "Counter sale", tickets: "Tickets", stations: "Stations", routes: "Routes", schedules: "Schedules",
    sold: "Seats sold", free: "Seats free", sales: "Sales", byRoute: "Sales by route", byBus: "Seats by bus",
    designer: "Ticket design", designerHelp: "Upload a photo or scan of this bus's ticket. Drag each field to where it belongs on your design.",
    upload: "Upload design", replace: "Replace design", remove: "Use the standard design", preview: "Preview with sample data", save: "Save positions",
    noTemplate: "This bus uses the standard ticket.", saved: "Saved. Open ticket screens update straight away.", removed: "Switched to the standard ticket.",
    dropHint: "PNG, JPEG or WebP, up to 5 MB",
    addBus: "Add bus", number: "Bus number", registration: "Registration", operator: "Operator", rows: "Rows", columns: "Seats per row", active: "Active", inactive: "Inactive",
    search: "Search tickets", status: "Status", all: "All",
  },
  common: { loading: "Loading…", retry: "Try again", save: "Save", cancel: "Cancel", close: "Close", error: "Something went wrong", required: "Required", language: "Language", noResults: "Nothing found", connection: { live: "Live", reconnecting: "Reconnecting", offline: "Offline" } },
};

export type Messages = typeof en;

export const bn: Messages = {
  brand: "বাস টিকিটিং",
  nav: { trips: "বাস খুঁজুন", tickets: "আমার টিকিট", admin: "অ্যাডমিন", signIn: "প্রবেশ করুন", signOut: "বের হোন", register: "অ্যাকাউন্ট খুলুন" },
  home: {
    headline: "সিট বেছে নিন। আমরা ধরে রাখব।",
    from: "কোথা থেকে", to: "কোথায়", date: "যাত্রার তারিখ", search: "বাস দেখুন",
    anywhere: "যেকোনো স্টেশন",
    liveTitle: "এইমাত্র বুকড", liveEmpty: "এখন যেসব সিট বিক্রি হচ্ছে, সেগুলো এখানে দেখা যাবে।",
    departures: "আজ ছাড়ছে", noDepartures: "আজ আর কোনো বাস নেই। আগামীকাল দেখুন।",
    seatsLeft: "{n}টি সিট বাকি", soldOut: "সব বিক্রি",
  },
  trips: { title: "{date} তারিখের বাস", none: "কোনো বাস মেলেনি। তারিখ বা স্টেশন বদলে দেখুন।", select: "সিট বেছে নিন", departs: "ছাড়ে", arrives: "পৌঁছায়", fare: "প্রতি সিটের ভাড়া" },
  seats: { available: "খালি", yours: "আপনার", sold: "বিক্রি", unavailable: "বন্ধ", driver: "চালক", front: "বাসের সামনে", updated: "{n} নম্বর সিট এইমাত্র বিক্রি হয়েছে", freed: "{n} নম্বর সিট আবার খালি", pick: "সিটে ট্যাপ করে বেছে নিন" },
  book: {
    passengers: "যাত্রীর তথ্য", name: "পুরো নাম", mobile: "মোবাইল নম্বর", gender: "লিঙ্গ", age: "বয়স", nid: "এনআইডি বা পাসপোর্ট (ঐচ্ছিক)", email: "নিশ্চিতকরণের ইমেইল (ঐচ্ছিক)",
    male: "পুরুষ", female: "নারী", other: "অন্যান্য", payment: "পেমেন্ট", cash: "নগদ", card: "কার্ড", mobileBanking: "মোবাইল ব্যাংকিং",
    total: "মোট", confirm: "{n}টি সিট বুক করুন", booking: "বুক হচ্ছে…", done: "বুক হয়েছে। আপনার টিকিট প্রস্তুত।", selectFirst: "অন্তত একটি সিট বেছে নিন", viewTicket: "টিকিট দেখুন",
    seatLine: "সিট {n}",
  },
  tickets: { title: "আমার টিকিট", empty: "এখনও কিছু বুক করেননি। আপনার টিকিট এখানে দেখা যাবে।", sold: "বৈধ", cancelled: "বাতিল", print: "টিকিট প্রিন্ট", cancel: "টিকিট বাতিল", reason: "বাতিলের কারণ", confirmCancel: "এই টিকিট বাতিল করুন", keep: "রেখে দিন", live: "লাইভ" },
  auth: {
    signInTitle: "আবার স্বাগতম", registerTitle: "আপনার অ্যাকাউন্ট খুলুন", username: "ইউজারনেম বা ইমেইল", password: "পাসওয়ার্ড", fullName: "পুরো নাম", email: "ইমেইল", phone: "মোবাইল নম্বর",
    signIn: "প্রবেশ করুন", register: "অ্যাকাউন্ট খুলুন", noAccount: "নতুন?", haveAccount: "আগেই অ্যাকাউন্ট আছে?",
  },
  admin: {
    dashboard: "আজকের চিত্র", buses: "বহর", counter: "কাউন্টার বিক্রি", tickets: "টিকিট", stations: "স্টেশন", routes: "রুট", schedules: "সময়সূচি",
    sold: "বিক্রি হওয়া সিট", free: "খালি সিট", sales: "বিক্রয়", byRoute: "রুট অনুযায়ী বিক্রয়", byBus: "বাস অনুযায়ী সিট",
    designer: "টিকিটের ডিজাইন", designerHelp: "এই বাসের টিকিটের ছবি বা স্ক্যান আপলোড করুন। প্রতিটি ঘর টেনে ডিজাইনের সঠিক জায়গায় বসান।",
    upload: "ডিজাইন আপলোড", replace: "ডিজাইন বদলান", remove: "সাধারণ ডিজাইন ব্যবহার করুন", preview: "নমুনা তথ্যসহ প্রিভিউ", save: "অবস্থান সংরক্ষণ",
    noTemplate: "এই বাস সাধারণ টিকিট ব্যবহার করছে।", saved: "সংরক্ষিত। খোলা টিকিট স্ক্রিনগুলো সঙ্গে সঙ্গে হালনাগাদ হবে।", removed: "সাধারণ টিকিটে ফেরা হয়েছে।",
    dropHint: "PNG, JPEG বা WebP, সর্বোচ্চ ৫ এমবি",
    addBus: "বাস যোগ করুন", number: "বাস নম্বর", registration: "রেজিস্ট্রেশন", operator: "অপারেটর", rows: "সারি", columns: "প্রতি সারিতে সিট", active: "সক্রিয়", inactive: "নিষ্ক্রিয়",
    search: "টিকিট খুঁজুন", status: "অবস্থা", all: "সব",
  },
  common: { loading: "লোড হচ্ছে…", retry: "আবার চেষ্টা করুন", save: "সংরক্ষণ", cancel: "বাতিল", close: "বন্ধ", error: "কিছু একটা ঠিক হয়নি", required: "আবশ্যক", language: "ভাষা", noResults: "কিছু পাওয়া যায়নি", connection: { live: "লাইভ", reconnecting: "আবার সংযোগ হচ্ছে", offline: "অফলাইন" } },
};
