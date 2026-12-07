import type { Locale } from '../config';

const divisionBn: Record<string, string> = {
  Barishal: 'বরিশাল',
  Chattogram: 'চট্টগ্রাম',
  Dhaka: 'ঢাকা',
  Khulna: 'খুলনা',
  Mymensingh: 'ময়মনসিংহ',
  Rajshahi: 'রাজশাহী',
  Rangpur: 'রংপুর',
  Sylhet: 'সিলেট',
};

const districtBn: Record<string, string> = {
  Barguna: 'বরগুনা', Barishal: 'বরিশাল', Bhola: 'ভোলা', Jhalokati: 'ঝালোকাঠি', Patuakhali: 'পটুয়াখালী', Pirojpur: 'পিরোজপুর',
  Bandarban: 'বান্দরবান', Brahmanbaria: 'ব্রাহ্মণবাড়িয়া', Chandpur: 'চাঁদপুর', Chattogram: 'চট্টগ্রাম', "Cox's Bazar": 'কক্সবাজার', Cumilla: 'কুমিল্লা', Feni: 'ফেনী', Khagrachhari: 'খাগড়াছড়ি', Lakshmipur: 'লক্ষ্মীপুর', Noakhali: 'নোয়াখালী', Rangamati: 'রাঙ্গামাটি',
  Dhaka: 'ঢাকা', Faridpur: 'ফরিদপুর', Gazipur: 'গাজীপুর', Gopalganj: 'গোপালগঞ্জ', Kishoreganj: 'কিশোরগঞ্জ', Madaripur: 'মাদারীপুর', Manikganj: 'মানিকগঞ্জ', Munshiganj: 'মুন্সিগঞ্জ', Narayanganj: 'নারায়ণগঞ্জ', Narsingdi: 'নরসিংদী', Rajbari: 'রাজবাড়ি', Shariatpur: 'শরীয়তপুর', Tangail: 'টাঙ্গাইল',
  Bagerhat: 'বাগেরহাট', Chuadanga: 'চুয়াডাঙ্গা', Jashore: 'যশোর', Jhenaidah: 'ঝিনাইদহ', Khulna: 'খুলনা', Kushtia: 'কুষ্টিয়া', Magura: 'মাগুরা', Meherpur: 'মেহেরপুর', Narail: 'নড়াইল', Satkhira: 'সাতক্ষীরা',
  Jamalpur: 'জামালপুর', Mymensingh: 'ময়মনসিংহ', Netrokona: 'নেত্রকোণা', Sherpur: 'শেরপুর',
  Bogura: 'বগুড়া', Chapainawabganj: 'চাঁপাইনবাবগঞ্জ', Joypurhat: 'জয়পুরহাট', Naogaon: 'নওগাঁ', Natore: 'নাটোর', Pabna: 'পাবনা', Rajshahi: 'রাজশাহী', Sirajganj: 'সিরাজগঞ্জ',
  Dinajpur: 'দিনাজপুর', Gaibandha: 'গাইবান্ধা', Kurigram: 'কুড়িগ্রাম', Lalmonirhat: 'লালমনিরহাট', Nilphamari: 'নীলফামারী', Panchagarh: 'পঞ্চগড়', Rangpur: 'রংপুর', Thakurgaon: 'ঠাকুরগাঁও',
  Habiganj: 'হবিগঞ্জ', Moulvibazar: 'মৌলভীবাজার', Sunamganj: 'সুনামগঞ্জ', Sylhet: 'সিলেট',
};

export function divisionLabel(division: string, locale: Locale): string {
  return locale === 'bn' ? divisionBn[division] ?? division : division;
}

export function districtLabel(district: string, locale: Locale): string {
  return locale === 'bn' ? districtBn[district] ?? district : district;
}

export function localizeRegion<T extends { division: string; district: string }>(region: T | undefined, locale: Locale): T | undefined {
  if (!region || locale !== 'bn') return region;
  return { ...region, division: divisionLabel(region.division, locale), district: districtLabel(region.district, locale) };
}
