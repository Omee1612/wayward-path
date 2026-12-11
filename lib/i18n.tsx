"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";

export type Lang = "bn" | "en";

const STRINGS = {
  appName: { bn: "সত্যপথ", en: "Wayward Path" },
  tagline: { bn: "Wayward Path — যাচাই করা খবরে নিরাপদ রাস্তা", en: "সত্যপথ — Safer routes from verified news" },
  map: { bn: "মানচিত্র", en: "Map" },
  isThisReal: { bn: "এটা কি সত্যি?", en: "Is this real?" },
  liveFeed: { bn: "লাইভ ফিড", en: "Live feed" },
  safeRoute: { bn: "নিরাপদ পথ", en: "Safe route" },
  filters: { bn: "ফিল্টার", en: "Filters" },
  aiReading: { bn: "AI খবর পড়ছে…", en: "AI reading…" },
  checking: { bn: "সত্যতা যাচাই হচ্ছে…", en: "Checking authenticity…" },
  replay: { bn: "গত ২৪ ঘণ্টা রিপ্লে", en: "Replay last 24 h" },
  noFeed: { bn: "এখনো কিছু নেই — ইনজেস্ট চালান", en: "Nothing yet — run an ingest" },
  from: { bn: "শুরু", en: "From" },
  to: { bn: "গন্তব্য", en: "To" },
  pickOnMap: { bn: "মানচিত্রে বাছুন", en: "Pick on map" },
  clickMapFor: { bn: "মানচিত্রে ক্লিক করুন:", en: "Click the map to set:" },
  findRoute: { bn: "নিরাপদ পথ খুঁজুন", en: "Find safe route" },
  searching: { bn: "খোঁজা হচ্ছে…", en: "Finding routes…" },
  departure: { bn: "যাত্রার সময়", en: "Departure time" },
  walk: { bn: "হাঁটা", en: "Walk" },
  motorbike: { bn: "মোটরসাইকেল", en: "Motorbike" },
  car: { bn: "গাড়ি/সিএনজি", en: "Car / CNG" },
  safest: { bn: "সবচেয়ে নিরাপদ", en: "Safest" },
  minutes: { bn: "মিনিট", en: "min" },
  km: { bn: "কিমি", en: "km" },
  vigilanceScore: { bn: "সত্যপথ স্কোর", en: "Shottopoth Score" },
  risk24: { bn: "২৪ ঘণ্টার ঝুঁকি", en: "24-hour risk" },
  noIncidentsOnRoute: { bn: "এই পথে কোনো রিপোর্ট করা ঘটনা নেই", en: "No reported incidents along this route" },
  types: { bn: "ধরন", en: "Type" },
  period: { bn: "সময়কাল", en: "Period" },
  status: { bn: "যাচাই অবস্থা", en: "Verification" },
  heatmap: { bn: "হিটম্যাপ", en: "Heatmap" },
  timeOfDay: { bn: "দিনের সময়", en: "Time of day" },
  any: { bn: "যেকোনো", en: "Any" },
  day: { bn: "দিন (৬টা–৬টা)", en: "Day (6–18)" },
  night: { bn: "রাত (৬টা–৬টা)", en: "Night (18–6)" },
  h24: { bn: "২৪ ঘণ্টা", en: "24 h" },
  d7: { bn: "৭ দিন", en: "7 days" },
  d30: { bn: "৩০ দিন", en: "30 days" },
  verified: { bn: "যাচাইকৃত", en: "Verified" },
  likely: { bn: "সম্ভাব্য", en: "Likely" },
  unverified: { bn: "অযাচাইকৃত", en: "Unverified" },
  debunked: { bn: "ভুয়া/খণ্ডিত", en: "Likely false" },
  sources: { bn: "উৎস", en: "Sources" },
  why: { bn: "কেন এই রেটিং", en: "Why this rating" },
  severity: { bn: "তীব্রতা", en: "Severity" },
  approxLocation: { bn: "আনুমানিক অবস্থান (জেলা পর্যায়)", en: "Approximate location (district level)" },
  close: { bn: "বন্ধ", en: "Close" },
  sos: { bn: "এসওএস", en: "SOS" },
  call999: { bn: "৯৯৯-এ কল করুন", en: "Call 999" },
  sosTitle: { bn: "জরুরি এসওএস", en: "Emergency SOS" },
  holdForSos: { bn: "৩ সেকেন্ড চেপে ধরুন", en: "Hold for 3 seconds" },
  sendingIn: { bn: "পাঠানো হবে", en: "Sending in" },
  cancel: { bn: "বাতিল", en: "Cancel" },
  silentMode: { bn: "নীরব এসওএস (সাইরেন ছাড়া)", en: "Silent SOS (no siren)" },
  locating: { bn: "অবস্থান নেওয়া হচ্ছে…", en: "Getting location…" },
  sosSentN: { bn: "{n} জন যোগাযোগকে লাইভ লোকেশনসহ পাঠানো হয়েছে", en: "Sent to {n} contact(s) with live location" },
  sosSentNoTg: { bn: "সার্ভারে পৌঁছেছে, কিন্তু টেলিগ্রামে কেউ যুক্ত নেই — এসএমএস পাঠান", en: "Reached the server, but no Telegram contacts are linked — send the SMS" },
  sosQueued: { bn: "ইন্টারনেট নেই — এসএমএস পাঠান। নেটওয়ার্ক ফিরলে এসওএস নিজে থেকেই যাবে।", en: "No internet — send the SMS. The SOS will go out by itself when the network returns." },
  sendSms: { bn: "এসএমএস পাঠান", en: "Send SMS" },
  siren: { bn: "সাইরেন", en: "Siren" },
  stopSiren: { bn: "সাইরেন বন্ধ", en: "Stop siren" },
  showQr: { bn: "কাছের মানুষের জন্য QR", en: "QR for a bystander" },
  qrHelp: { bn: "যে কেউ স্ক্যান করে নিজের ফোন থেকে আপনার বার্তা পাঠাতে পারবেন", en: "Anyone can scan this and send your message from their phone" },
  chirp: { bn: "শব্দে পাঠান (সাউন্ড রিলে)", en: "Send over sound (relay)" },
  chirping: { bn: "শব্দ পাঠানো হচ্ছে…", en: "Chirping…" },
  imSafe: { bn: "আমি এখন নিরাপদ", en: "I'm safe now" },
  liveSharing: { bn: "লাইভ লোকেশন শেয়ার হচ্ছে", en: "Sharing live location" },
  trustedContacts: { bn: "বিশ্বস্ত যোগাযোগ", en: "Trusted contacts" },
  contactsHelp: { bn: "নম্বরগুলো শুধু এই ফোনে থাকে — এসএমএস পাঠানোর জন্য।", en: "Numbers stay on this phone — used only for the SMS." },
  yourName: { bn: "আপনার নাম (বার্তায় যাবে)", en: "Your name (shown in alerts)" },
  name: { bn: "নাম", en: "Name" },
  phone: { bn: "ফোন", en: "Phone" },
  add: { bn: "যোগ করুন", en: "Add" },
  remove: { bn: "মুছুন", en: "Remove" },
  telegramShare: { bn: "এই লিংকটি যোগাযোগদের পাঠান — তাঁরা Start চাপলে টেলিগ্রামে লাইভ এসওএস পাবেন:", en: "Send this link to your contacts — once they press Start they get live SOS alerts on Telegram:" },
  telegramLinked: { bn: "টেলিগ্রামে যুক্ত:", en: "Linked on Telegram:" },
  telegramNone: { bn: "এখনো কেউ যুক্ত হননি", en: "Nobody linked yet" },
  telegramOff: { bn: "টেলিগ্রাম বট সেট করা নেই — শুধু এসএমএস কাজ করবে", en: "Telegram bot not configured — SMS only" },
  copy: { bn: "কপি", en: "Copy" },
  safeWalk: { bn: "নিরাপদ হাঁটা টাইমার", en: "Safe-walk timer" },
  safeWalkHelp: { bn: "সময়মতো চেক-ইন না করলে যোগাযোগরা আপনার শেষ অবস্থানসহ সতর্কবার্তা পাবেন — ফোন ছিনতাই বা বন্ধ হলেও।", en: "If you don't check in on time, contacts get an alert with your last location — even if your phone is snatched or off." },
  arriveBy: { bn: "পৌঁছাব", en: "I'll arrive by" },
  startTimer: { bn: "টাইমার শুরু", en: "Start timer" },
  checkIn: { bn: "পৌঁছে গেছি ✓", en: "I've arrived ✓" },
  checkInBy: { bn: "চেক-ইন করতে হবে", en: "Check in by" },
  checkedIn: { bn: "চেক-ইন হয়েছে। নিরাপদে থাকুন!", en: "Checked in. Stay safe!" },
  helpMode: { bn: "আশেপাশের এসওএস শুনুন", en: "Listen for nearby SOS" },
  helpModeHelp: { bn: "ইন্টারনেট নেই এমন কারও ফোনের শব্দ-সংকেত শুনে আপনার ফোন সেটি পৌঁছে দেবে।", en: "Your phone hears the sound signal from someone with no internet and forwards it." },
  listening: { bn: "শুনছি…", en: "Listening…" },
  stopListening: { bn: "শোনা বন্ধ", en: "Stop listening" },
  heardSos: { bn: "কাছে কেউ এসওএস পাঠিয়েছেন!", en: "Someone nearby sent an SOS!" },
  relayed: { bn: "তাঁর যোগাযোগদের কাছে পৌঁছে দেওয়া হয়েছে", en: "Forwarded to their contacts" },
  relayQueued: { bn: "নেটওয়ার্ক ফিরলে পৌঁছে দেওয়া হবে", en: "Will be forwarded when the network returns" },
  nearestHelp: { bn: "কাছের থানা ও হাসপাতাল", en: "Nearest police & hospitals" },
  offlineBanner: { bn: "আপনি অফলাইন — এসওএস এসএমএস ও শব্দে কাজ করবে", en: "You're offline — SOS will use SMS and sound" },
  queuedSent: { bn: "অফলাইনে রাখা এসওএস পাঠানো হয়েছে", en: "Queued SOS sent" },
  shakeHint: { bn: "অ্যান্ড্রয়েডে ফোন জোরে ঝাঁকালেও এসওএস কাউন্টডাউন শুরু হয়।", en: "On Android, shaking the phone hard also starts the SOS countdown." },
  trackTitle: { bn: "লাইভ এসওএস লোকেশন", en: "Live SOS location" },
  sosResolved: { bn: "এই এসওএস বন্ধ হয়েছে — তিনি নিরাপদ বলে জানিয়েছেন।", en: "This SOS is closed — they marked themselves safe." },
  lastUpdate: { bn: "শেষ আপডেট", en: "Last update" },
  openInMaps: { bn: "Google Maps-এ খুলুন", en: "Open in Google Maps" },
  viaSound: { bn: "কাছের ফোন শব্দের মাধ্যমে পাঠিয়েছে", en: "Relayed by a nearby phone over sound" },
  notFound: { bn: "পাওয়া যায়নি", en: "Not found" },
  addScreenshot: { bn: "স্ক্রিনশট যোগ করুন", en: "Add a screenshot" },
  allTypes: { bn: "সব", en: "All" },
  checkDone: { bn: "যাচাই সম্পন্ন", en: "Check complete" },
  chirpDone: { bn: "শব্দ-সংকেত পাঠানো হয়েছে", en: "Sound signal sent" },
  clearFilters: { bn: "ফিল্টার মুছুন", en: "Clear filters" },
  colType: { bn: "ধরন", en: "Type" },
  colPlace: { bn: "স্থান", en: "Place" },
  colTime: { bn: "সময়", en: "Time" },
  colSources: { bn: "উৎস", en: "Sources" },
  contactAdded: { bn: "যোগাযোগ যোগ হয়েছে", en: "Contact added" },
  contactInvalid: { bn: "নাম ও সঠিক ফোন নম্বর দিন", en: "Enter a name and a valid phone number" },
  copied: { bn: "কপি হয়েছে", en: "Copied" },
  feedError: { bn: "ফিড লোড হয়নি — সংযোগ দেখে আবার চেষ্টা করুন।", en: "Couldn't load the feed — check your connection and try again." },
  heard: { bn: "শুনেছি", en: "Heard" },
  justVerified: { bn: "এইমাত্র যাচাই হলো", en: "Just verified" },
  loadError: { bn: "লোড করা যায়নি। আবার চেষ্টা করুন।", en: "Couldn't load this. Please try again." },
  markedSafe: { bn: "নিরাপদ হিসেবে চিহ্নিত — এসওএস বন্ধ", en: "Marked safe — SOS closed" },
  micDenied: { bn: "মাইক্রোফোনের অনুমতি দেওয়া হয়নি। ব্রাউজার সেটিংসে অনুমতি দিন।", en: "Microphone permission was denied. Allow it in your browser settings." },
  myLocation: { bn: "আমার অবস্থান", en: "My location" },
  navArrived: { bn: "গন্তব্যে পৌঁছেছেন", en: "You have arrived" },
  navPreview: { bn: "যাত্রা সিমুলেট করুন", en: "Simulate trip" },
  navPreviewHint: { bn: "জিপিএস ছাড়াই পথটি সিমুলেট করে শুনুন", en: "Simulate the trip without GPS and hear the directions" },
  navStart: { bn: "নেভিগেশন শুরু করুন", en: "Start navigation" },
  mapLoadError: { bn: "ঘটনাগুলো লোড করা যায়নি", en: "Couldn't load incidents" },
  mapLoadErrorBody: { bn: "ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন। এসওএস তবুও কাজ করে।", en: "Check your connection and try again. SOS still works." },
  tryAgain: { bn: "আবার চেষ্টা করুন", en: "Try again" },
  navStarting: { bn: "নেভিগেশন শুরু হচ্ছে", en: "Starting navigation" },
  gpsDenied: { bn: "লোকেশনের অনুমতি নেই। অনুমতি দিন, অথবা \"যাত্রা সিমুলেট করুন\" ব্যবহার করুন।", en: "Location is blocked. Allow it, or use \"Simulate trip\"." },
  gpsUnavailable: { bn: "জিপিএস পাওয়া যাচ্ছে না। \"যাত্রা সিমুলেট করুন\" ব্যবহার করে দেখুন।", en: "GPS isn’t available. Try \"Simulate trip\"." },
  navStopped: { bn: "নেভিগেশন বন্ধ হয়েছে", en: "Navigation stopped" },
  navNotRunning: { bn: "নেভিগেশন চলছে না।", en: "Navigation isn’t running." },
  fastest: { bn: "দ্রুততম", en: "Fastest" },
  compareTitle: { bn: "নিরাপদতম বনাম দ্রুততম", en: "Safest vs fastest" },
  sameRoute: { bn: "দ্রুততম পথটিই সবচেয়ে নিরাপদ", en: "The fastest route is also the safest" },
  incidentsNear: { bn: "টি রিপোর্ট করা ঘটনা কাছে", en: "reported incidents nearby" },
  incidentNear: { bn: "টি রিপোর্ট করা ঘটনা কাছে", en: "reported incident nearby" },
  selectedRoute: { bn: "বেছে নেওয়া", en: "Selected" },
  muteVoice: { bn: "কণ্ঠ বন্ধ করুন", en: "Mute voice" },
  unmuteVoice: { bn: "কণ্ঠ চালু করুন", en: "Unmute voice" },
  vNeedRoute: { bn: "আগে মানচিত্রে একটি পথ খুঁজুন, তারপর বলুন \"নিরাপদ পথ\", \"দ্রুত পথ\" বা \"শুরু করো\"।", en: "Find a route on the map first, then say \"safest route\", \"fastest route\" or \"start\"." },
  navStop: { bn: "থামুন", en: "Stop" },
  needStart: { bn: "অবস্থান পাওয়া যায়নি — শুরুর জায়গা বেছে নিন", en: "Couldn't get your location — choose a starting point" },
  noFactchecks: { bn: "এখনো কোনো ফ্যাক্ট-চেক নেই", en: "No fact-checks yet" },
  noFeedBody: { bn: "নতুন খবর আসতে ১০ মিনিট পর্যন্ত লাগতে পারে।", en: "New reports can take up to 10 minutes to arrive." },
  noLocation: { bn: "অবস্থান পাওয়া যায়নি — অনুমতি দিন বা জায়গার নাম লিখুন", en: "Couldn't get your location — allow it or type a place" },
  noMatchTitle: { bn: "এই ফিল্টারে কোনো ঘটনা নেই", en: "No incidents match these filters" },
  noMatchBody: { bn: "সময়কাল বাড়ান বা অন্য ধরন বেছে নিন।", en: "Try a longer period or another type." },
  noRouteYet: { bn: "শুরু ও গন্তব্য বেছে নিন", en: "Choose a start and a destination" },
  noRouteYetBody: { bn: "নাম লিখুন, 'আমার অবস্থান' চাপুন, বা মানচিত্রে বাছুন।", en: "Type a place, tap 'my location', or pick on the map." },
  noSpeech: { bn: "এই ব্রাউজারে কণ্ঠ বাজে না — দিকনির্দেশ লেখায় দেখানো হবে।", en: "This browser can't speak — directions will show as text." },
  openMap: { bn: "লাইভ মানচিত্র খুলুন", en: "Open the live map" },
  routeFound: { bn: "{n}টি পথ পাওয়া গেছে", en: "Found {n} routes" },
  routeHint: { bn: "শুরু ও গন্তব্য দুটোই দিন", en: "Enter both a start and a destination" },
  timerStarted: { bn: "টাইমার চালু হয়েছে", en: "Timer started" },
  travelMode: { bn: "যাতায়াতের ধরন", en: "Travel mode" },
  vArea: { bn: "এই এলাকার নিরাপত্তা দেখাচ্ছি", en: "Showing this area's safety" },
  vExamples: { bn: "বলুন: \"উত্তরা যাব\", \"নিরাপদ পথ\", \"দ্রুত পথ\", \"শুরু করো\", \"থামো\"", en: "Say: \"route to Uttara\", \"safest route\", \"fastest route\", \"start\", \"stop\"" },
  vNoPlace: { bn: "জায়গার নাম বুঝিনি — যেমন বলুন \"উত্তরা যাব\"", en: "I didn't catch the place — try \"route to Uttara\"" },
  vNoSpeech: { bn: "কিছু শুনিনি — আবার চেষ্টা করুন", en: "I didn't hear anything — try again" },
  vRoute: { bn: "নিরাপদ পথ খুঁজছি:", en: "Finding a safe route to" },
  vShowing: { bn: "দেখাচ্ছি", en: "Showing" },
  vSos: { bn: "এসওএস কাউন্টডাউন শুরু — বাতিল করতে 'বাতিল' চাপুন", en: "SOS countdown started — tap Cancel to stop it" },
  vUnknown: { bn: "বুঝতে পারিনি। বলুন: \"উত্তরা যাব\", \"নিরাপদ পথ\", \"দ্রুত পথ\", \"শুরু করো\", \"থামো\", \"দুর্ঘটনা দেখাও\" বা \"এসওএস\"", en: "Sorry, I didn’t get that. Try: \"route to Uttara\", \"safest route\", \"fastest route\", \"start\", \"stop\", \"show accidents\" or \"SOS\"" },
  voiceCommand: { bn: "কণ্ঠে নির্দেশ দিন", en: "Voice command" },
  voiceSosHint: { bn: "মাইক চেপে \"এসওএস\" বললেও কাউন্টডাউন শুরু হয়।", en: "Saying \"SOS\" to the mic also starts the countdown." },
  voiceTeaser: { bn: "মাইক বোতাম চেপে বলুন \"উত্তরা যাব\" বা \"দুর্ঘটনা দেখাও\" — বাংলা ও ইংরেজি দুটোই বোঝে।", en: "Tap the mic and say \"route to Uttara\" or \"show accidents\" — Bangla or English." },
  voiceUnsupported: { bn: "এই ব্রাউজারে কণ্ঠ-নির্দেশ চলে না (Chrome বা Edge-এ চেষ্টা করুন)। সবকিছু স্পর্শেই ব্যবহার করা যায়।", en: "Voice commands aren't supported in this browser (try Chrome or Edge). Everything still works by touch." },
  voteError: { bn: "মত দেওয়া যায়নি — আবার চেষ্টা করুন", en: "Couldn't record your vote — try again" },
  explaining: { bn: "AI ব্যাখ্যা লিখছে…", en: "AI is explaining…" },
  areaTitle: { bn: "এলাকার নিরাপত্তা", en: "Area safety" },
  areaLast30: { bn: "গত ৩০ দিনে ১.৫ কিমির মধ্যে", en: "Within 1.5 km, last 30 days" },
  worstHours: { bn: "সবচেয়ে ঝুঁকির সময়", en: "Riskiest hours" },
  trendUp: { bn: "আগের ৩০ দিনের চেয়ে বেশি", en: "more than the previous 30 days" },
  trendDown: { bn: "আগের ৩০ দিনের চেয়ে কম", en: "fewer than the previous 30 days" },
  trendSame: { bn: "আগের ৩০ দিনের মতোই", en: "about the same as the previous 30 days" },
  noAreaData: { bn: "এখানে কাছাকাছি কোনো রিপোর্ট করা ঘটনা নেই", en: "No reported incidents nearby" },
  tapForArea: { bn: "এলাকার নিরাপত্তা দেখতে মানচিত্রে ট্যাপ করুন", en: "Tap the map for area safety" },
  sawThis: { bn: "আমিও দেখেছি", en: "I saw this too" },
  thisIsFalse: { bn: "এটা ভুল", en: "This is false" },
  thanksVote: { bn: "ধন্যবাদ — আপনার মত যোগ হয়েছে", en: "Thanks — your input was added" },
  alreadyVoted: { bn: "আপনি আগেই মত দিয়েছেন", en: "You already voted on this" },
  communityVotes: { bn: "কমিউনিটি", en: "Community" },
  about: { bn: "সম্পর্কে", en: "About" },
  recentlyDebunked: { bn: "সম্প্রতি ভুয়া প্রমাণিত (বাংলাদেশ)", en: "Recently debunked in Bangladesh" },
  incidents: { bn: "ঘটনা", en: "incidents" },
  checkTitle: { bn: "এই পোস্টটি কি সত্যি?", en: "Is this post real?" },
  checkIntro: {
    bn: "ফেসবুক বা অন্য কোথাও দেখা কোনো ঘটনার পোস্ট পেস্ট করুন বা স্ক্রিনশট দিন। AI সংবাদ, অন্য পোস্ট আর ফ্যাক্ট-চেক মিলিয়ে দেখবে।",
    en: "Paste a post about an incident, or upload a screenshot. AI checks it against news, other posts and fact-checks.",
  },
  postText: { bn: "পোস্টের লেখা", en: "Post text" },
  postLink: { bn: "পোস্টের লিংক (ঐচ্ছিক)", en: "Post link (optional)" },
  screenshot: { bn: "স্ক্রিনশট (ঐচ্ছিক)", en: "Screenshot (optional)" },
  checkIt: { bn: "যাচাই করুন", en: "Check it" },
  authenticity: { bn: "সত্যতা স্কোর", en: "Authenticity Score" },
  matches: { bn: "মিলে যাওয়া উৎস", en: "Matching sources" },
  addedToMap: { bn: "মানচিত্রে যোগ হয়েছে", en: "Added to the map" },
  mergedToMap: { bn: "মানচিত্রের একটি ঘটনার সঙ্গে যুক্ত হয়েছে", en: "Linked to an incident on the map" },
  viewOnMap: { bn: "মানচিত্রে দেখুন", en: "View on map" },
  aiOff: { bn: "AI বন্ধ — কীওয়ার্ড দিয়ে আনুমানিক যাচাই", en: "AI off — keyword-based estimate only" },
  aiChecked: { bn: "AI-যাচাইকৃত অনুমান, প্রমাণ নয়", en: "AI-checked estimate, not proof" },
  near: { bn: "কাছে", en: "near" },
  otherRoutesPass: { bn: "অন্য পথগুলো এসব ঘটনার কাছ দিয়ে যায়:", en: "Other routes pass reported incidents near:" },
} as const;

export type StringKey = keyof typeof STRINGS;

// Language lives in localStorage (per-viewer convenience); memLang keeps it working when storage is blocked.
let memLang: Lang | null = null;
const listeners = new Set<() => void>();
function readLang(): Lang {
  if (memLang) return memLang;
  try {
    return localStorage.getItem("lang") === "en" ? "en" : "bn";
  } catch {
    return "bn";
  }
}
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};

function setLang(l: Lang) {
  memLang = l;
  try {
    localStorage.setItem("lang", l);
  } catch {}
  listeners.forEach((f) => f());
}

/**
 * Every component reads the store itself (not via a context value): during each component's own hydration
 * React then uses the server snapshot ("bn"), so parts that hydrate later inside Suspense boundaries
 * (header, map) match their server HTML, and switch to the saved language right after.
 */
export function useI18n() {
  const lang = useSyncExternalStore(subscribe, readLang, () => "bn" as Lang);
  return { lang, setLang, t: (k: StringKey) => STRINGS[k][lang] };
}

/** Keeps <html lang> in sync with the chosen language. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const { lang } = useI18n();
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return <>{children}</>;
}

export function timeAgo(iso: string, lang: Lang): string {
  // Some feeds stamp local time as GMT, which puts items in the future; never show "in 13 hours".
  const diff = Math.min(0, (Date.parse(iso) - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(lang === "bn" ? "bn-BD" : "en", { numeric: "auto" });
  const abs = Math.abs(diff);
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  return rtf.format(Math.round(diff / 86400), "day");
}

export const num = (n: number, lang: Lang) => new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en").format(n);

export function hourLabel(h: number, lang: Lang): string {
  const d = new Date(Date.UTC(2026, 0, 1, h));
  return new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en", { hour: "numeric", hour12: true, timeZone: "UTC" }).format(d);
}
