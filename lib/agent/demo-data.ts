import { SkillObservation, StudentSkill } from "../contracts/agent";

export const sami = { id: "demo-sami", name: "سامي", age: 7 };
export const target = StudentSkill.parse({
  id: "demo-play", studentId: sami.id,
  skill: {
    id: "help", name: "طلب المساعدة باستقلالية",
    definition: "أثناء اللعب، يطلب سامي المساعدة من تلقاء نفسه بكلمة أو إشارة أو بطاقة أو جهاز تواصل. إذا ذكّره شخص أولًا، نحسبها محاولة بمساعدة.",
  },
});

const common = { studentSkillId: target.id, opportunities: 10, status: "observed", promptType: "verbal", context: "اللعب بالمكعبات" };
export const school = SkillObservation.parse({ ...common, environment: "school", independent: 9, prompted: 1 });
export const home = SkillObservation.parse({ ...common, environment: "home", independent: 3, prompted: 5 });
