/** محتوى التقرير اليومي كما يُخزَّن في reports.content (القسم 7.1). */
export type ReportContent = {
  greeting: string;
  learned: string;
  behavior: string;
  highlight: string | null;
  teacher_message: string | null;
  activity: {
    title: string;
    why: string;
    steps: string[];
    materials: string[];
    duration_minutes: number | null;
    tip: string;
  };
  encouragement: string;
};
