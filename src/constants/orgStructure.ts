import { ComplaintStage, Role, TimeGranularity, UserStatus, WorkloadCategory } from '../types/nvc';

export interface ShakhaDef {
  id: string;
  code: string;
  name: string;
  mahashakhaId: string;
}

export interface MahashakhaDef {
  id: string;
  code: string;
  name: string;
  shortName: string;
  shakhas: ShakhaDef[];
}

export const MAHASHAKHA_LIST: MahashakhaDef[] = [
  {
    id: 'mahashakha_1',
    code: '१',
    name: 'प्रशासन तथा सूचना सङ्कलन महाशाखा',
    shortName: 'प्रशासन तथा सूचना सङ्कलन',
    shakhas: [
      {
        id: 'shakha_1_a',
        code: 'क',
        name: 'प्रशासन, योजना तथा अनुगमन शाखा',
        mahashakhaId: 'mahashakha_1',
      },
      {
        id: 'shakha_1_b',
        code: 'ख',
        name: 'सूचना सङ्कलन तथा उजुरी व्यवस्थापन शाखा',
        mahashakhaId: 'mahashakha_1',
      },
      {
        id: 'shakha_1_c',
        code: 'ग',
        name: 'आर्थिक प्रशासन शाखा',
        mahashakhaId: 'mahashakha_1',
      },
      {
        id: 'shakha_1_d',
        code: 'घ',
        name: 'उजुरी छानविन तथा अन्वेषण शाखा',
        mahashakhaId: 'mahashakha_1',
      },
      {
        id: 'shakha_1_e',
        code: 'ङ',
        name: 'कानूनी राय तथा परामर्श शाखा',
        mahashakhaId: 'mahashakha_1',
      },
      {
        id: 'shakha_1_f',
        code: 'च',
        name: 'सम्पत्ति विवरण तथा आय अनुगमन शाखा',
        mahashakhaId: 'mahashakha_1',
      },
      {
        id: 'shakha_1_g',
        code: 'छ',
        name: 'निर्णय कार्यान्वयन तथा अभिलेख व्यवस्थापन शाखा',
        mahashakhaId: 'mahashakha_1',
      },
    ],
  },
  {
    id: 'mahashakha_2',
    code: '२',
    name: 'प्राविधिक परीक्षण तथा अनुगमन महाशाखा',
    shortName: 'प्राविधिक परीक्षण तथा अनुगमन',
    shakhas: [
      {
        id: 'shakha_2_a',
        code: 'क',
        name: 'प्राविधिक परीक्षण शाखा',
        mahashakhaId: 'mahashakha_2',
      },
      {
        id: 'shakha_2_b',
        code: 'ख',
        name: 'प्राविधिक छानविन तथा अनुगमन शाखा',
        mahashakhaId: 'mahashakha_2',
      },
      {
        id: 'shakha_2_c',
        code: 'ग',
        name: 'प्रयोगशाला परीक्षण शाखा',
        mahashakhaId: 'mahashakha_2',
      },
      {
        id: 'shakha_2_d',
        code: 'घ',
        name: 'प्राविधिक परीक्षण तालिम तथा क्षमता विकास शाखा',
        mahashakhaId: 'mahashakha_2',
      },
      {
        id: 'shakha_2_e',
        code: 'ङ',
        name: 'सूचना प्रविधि शाखा',
        mahashakhaId: 'mahashakha_2',
      },
    ],
  },
  {
    id: 'mahashakha_3',
    code: '३',
    name: 'प्रहरी महाशाखा',
    shortName: 'प्रहरी महाशाखा',
    shakhas: [
      {
        id: 'shakha_3_a',
        code: 'क',
        name: 'प्रहरी शाखा',
        mahashakhaId: 'mahashakha_3',
      },
    ],
  },
];

export const ALL_SHAKHAS: ShakhaDef[] = MAHASHAKHA_LIST.flatMap((m) => m.shakhas);

export const NATIONAL_VIGILANCE_CENTER_ID = 'national_vigilance_center';
export const NATIONAL_VIGILANCE_CENTER_NAME = 'राष्ट्रिय सतर्कता केन्द्र';

export function getMahashakhaById(id: string): MahashakhaDef | undefined {
  return MAHASHAKHA_LIST.find((m) => m.id === id);
}

export function getShakhaById(id: string): ShakhaDef | undefined {
  return ALL_SHAKHAS.find((s) => s.id === id);
}

export function getShakhaName(id: string): string | undefined {
  if (id === NATIONAL_VIGILANCE_CENTER_ID) return NATIONAL_VIGILANCE_CENTER_NAME;
  return getShakhaById(id)?.name;
}

export const WORKLOAD_CATEGORIES: { id: WorkloadCategory; label: string; color: string }[] = [
  { id: 'office_monitoring', label: 'कार्यालय अनुगमन', color: '#0F2942' },
  { id: 'complaint_investigation', label: 'उजुरी छानविन', color: '#B91C1C' },
  { id: 'report_writing', label: 'प्रतिवेदन लेखन', color: '#1D4ED8' },
  { id: 'meeting_prep', label: 'बैठक तयारी', color: '#0F766E' },
  { id: 'correspondence', label: 'पत्राचार', color: '#B45309' },
  { id: 'technical_audit', label: 'प्राविधिक परीक्षण', color: '#4338CA' },
  { id: 'asset_declaration', label: 'सम्पत्ति विवरण सम्बन्धी', color: '#7C3AED' },
  { id: 'other', label: 'अन्य कार्य', color: '#475569' },
];

export function getCategoryLabel(category: WorkloadCategory): string {
  return WORKLOAD_CATEGORIES.find((c) => c.id === category)?.label ?? category;
}

export function getCategoryColor(category: WorkloadCategory): string {
  return WORKLOAD_CATEGORIES.find((c) => c.id === category)?.color ?? '#475569';
}

export const COMPLAINT_STAGES: { id: ComplaintStage; label: string; shortLabel: string }[] = [
  { id: 'entry', label: 'उजुरी इन्ट्री तथा दर्ता', shortLabel: 'उजुरी इन्ट्री' },
  { id: 'meeting_submit', label: 'बैठकमा पेश', shortLabel: 'बैठक पेश' },
  { id: 'minute_prep', label: 'बैठकको माइन्युट तयारी', shortLabel: 'माइन्युट तयारी' },
  { id: 'correspondence', label: 'पत्राचार तथा जवाफ माग', shortLabel: 'पत्राचार' },
  { id: 'memo_decision', label: 'निर्णयका लागि टीप्पणी पेश', shortLabel: 'टीप्पणी पेश' },
  { id: 'implementation_letter', label: 'निर्णय कार्यान्वयनका लागि लेखी पठाउने', shortLabel: 'कार्यान्वयन पत्र' },
  { id: 'implementation_followup', label: 'निर्णय कार्यान्वयनको जानकारी माग', shortLabel: 'जानकारी माग' },
  { id: 'other', label: 'अन्य', shortLabel: 'अन्य' },
];

export const COMPLAINT_LOG_STAGES: {
  id: ComplaintStage;
  label: string;
  shortLabel: string;
}[] = [
  ...COMPLAINT_STAGES,
  { id: 'disposed', label: 'फर्छ्यौट', shortLabel: 'फर्छ्यौट' },
];

export function getStageLabel(stage: string): string {
  return COMPLAINT_LOG_STAGES.find((s) => s.id === stage)?.label ?? stage;
}

export function getStageShortLabel(stage: string): string {
  return COMPLAINT_LOG_STAGES.find((s) => s.id === stage)?.shortLabel ?? stage;
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'प्रणाली प्रशासक (Admin)',
  mahashakha: 'महाशाखा प्रमुख',
  shakha: 'शाखा प्रमुख (सुपरीवेक्षक)',
  officer: 'अधिकृत',
};

export function normalizeOfficialTitle(value: string): string {
  return value.replace(/प्रमुख\s*आयुक्त(?:\s*\/\s*सचिव)?/g, 'सचिव');
}

export const STATUS_LABELS: Record<UserStatus, string> = {
  active: 'सक्रिय',
  inactive: 'निष्क्रिय',
};

export const GRANULARITY_LABELS: { id: TimeGranularity; label: string }[] = [
  { id: 'daily', label: 'दैनिक' },
  { id: 'weekly', label: 'साप्ताहिक' },
  { id: 'monthly', label: 'मासिक' },
  { id: 'quarterly', label: 'त्रैमासिक' },
  { id: 'annual', label: 'वार्षिक' },
];

export const FISCAL_QUARTERS = [
  { id: 1, label: 'प्रथम त्रैमासिक (साउन - असोज)', months: [4, 5, 6] },
  { id: 2, label: 'दोस्रो त्रैमासिक (कार्तिक - पुष)', months: [7, 8, 9] },
  { id: 3, label: 'तेस्रो त्रैमासिक (माघ - चैत)', months: [10, 11, 12] },
  { id: 4, label: 'चौथो त्रैमासिक (बैशाख - असार)', months: [1, 2, 3] },
];

export const BOOTSTRAP_ADMIN_EMAIL = 'nvcdiary@gmail.com';
