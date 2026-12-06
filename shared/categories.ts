import type { BilingualText } from '../src/types/domain';

export interface StandardCategoryMeta {
  category_id: string;
  category_name: BilingualText;
  description: BilingualText;
}

export const STANDARD_CATEGORIES: StandardCategoryMeta[] = [
  {
    category_id: 'cat_pothole',
    category_name: { bn: 'ভাঙা সড়ক / গর্ত', en: 'Pothole & Road Damage' },
    description: {
      bn: 'রাস্তার পৃষ্ঠ ক্ষতিগ্রস্ত হওয়া, গভীর গর্ত বা অ্যাসফল্ট ফাটল',
      en: 'Damaged road surface, deep potholes, or asphalt collapse',
    },
  },
  {
    category_id: 'cat_waterlogging',
    category_name: { bn: 'জলাবদ্ধতা', en: 'Waterlogging' },
    description: {
      bn: 'বৃষ্টি বা ড্রেনেজ সমস্যার কারণে সড়কে পানি জমে যাওয়া',
      en: 'Standing water on roads caused by rainfall or blocked drainage',
    },
  },
  {
    category_id: 'cat_hazard',
    category_name: { bn: 'দুর্ঘটনাপ্রবণ ঝুঁকি', en: 'Accident-Prone Hazard' },
    description: {
      bn: 'সড়ক বাধা, ভাঙা ডিভাইডার, অন্ধ মোড় বা খোলা ম্যানহোল',
      en: 'Road obstacles, broken dividers, blind turns, or uncovered manholes',
    },
  },
  {
    category_id: 'cat_streetlight',
    category_name: { bn: 'সড়কবাতি বিকল', en: 'Streetlight Failure' },
    description: {
      bn: 'রাতে সড়কে আলোর অভাব যা নিরাপত্তার ঝুঁকি তৈরি করে',
      en: 'Non-functional streetlights creating nighttime visibility hazards',
    },
  },
];

export function getBilingualCategoryMeta(categoryId: string): StandardCategoryMeta | undefined {
  return STANDARD_CATEGORIES.find((c) => c.category_id === categoryId);
}
