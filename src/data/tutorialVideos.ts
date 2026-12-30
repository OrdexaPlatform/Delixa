export interface TutorialEpisode {
  id: number;
  slug: string;
  title: string;
  summary: string;
  duration: string;
  url: string;
}

const STORAGE_BASE =
  'https://glnbfttcjzkcozurvzby.supabase.co/storage/v1/object/public/delixa-videos';

export const TUTORIAL_EPISODES: TutorialEpisode[] = [
  {
    id: 1,
    slug: 'ep01-create-account',
    title: 'إنشاء حساب شركة',
    summary: 'تسجيل شركة شحن جديدة، أول دخول للوحة التحكم، وضبط بيانات الشركة.',
    duration: '١:١١',
    url: `${STORAGE_BASE}/ep01-create-account.mp4`,
  },
  {
    id: 2,
    slug: 'ep02-merchants',
    title: 'المتاجر والتجار',
    summary: 'إضافة متجر، بياناته، وربطه بالشحنات والتسويات.',
    duration: '١:١٠',
    url: `${STORAGE_BASE}/ep02-merchants.mp4`,
  },
  {
    id: 3,
    slug: 'ep03-couriers',
    title: 'المناديب وبوابتهم',
    summary: 'إضافة مندوب، كود الموظف، ودخوله من بوابة المندوب على الموبايل.',
    duration: '١:١١',
    url: `${STORAGE_BASE}/ep03-couriers.mp4`,
  },
  {
    id: 4,
    slug: 'ep04-create-shipment',
    title: 'إنشاء شحنة',
    summary: 'شحنة جديدة من الصفر: العميل، العنوان، التحصيل، وموعد التسليم.',
    duration: '١:١١',
    url: `${STORAGE_BASE}/ep04-create-shipment.mp4`,
  },
  {
    id: 5,
    slug: 'ep05-excel-import',
    title: 'استيراد شحنات من Excel',
    summary: 'رفع ملف إكسل، مطابقة الأعمدة، مراجعة الصفوف، والاستيراد دفعة واحدة.',
    duration: '١:٠٦',
    url: `${STORAGE_BASE}/ep05-excel-import.mp4`,
  },
  {
    id: 6,
    slug: 'ep06-collections-reports',
    title: 'التحصيلات والتقارير',
    summary: 'تسوية كاش بإيصال، سجل التسويات، وتصدير التقارير.',
    duration: '١:٠٤',
    url: `${STORAGE_BASE}/ep06-collections-reports.mp4`,
  },
  {
    id: 7,
    slug: 'ep07-returns',
    title: 'المرتجعات',
    summary: 'متابعة المرتجعات، فلترتها، وبدء نقل المرتجع واستلامه من المندوب.',
    duration: '١:١٨',
    url: `${STORAGE_BASE}/ep07-returns.mp4`,
  },
];
