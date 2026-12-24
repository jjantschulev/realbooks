import { normalize } from "../../src/search.ts";

const SAME: Record<string, string> = {
  "12th street rag": "hoopii", "bongo bop": "parker", "call for all demons": "sun ra", "childrens song": "monk", "como en vietnam": "swallow", cool: "bernstein", cruising: "robinson", "fool that i am": "hunt", iris: "shorter", "just around the corner": "hancock",
  "laugh clown laugh": "lewis", louise: "whiting", "mellow mood": "smith", "nancy with the laughing face": "van heusen", "not ethiopia": "", "quiet girl": "bernstein", "real guitarist": "", "send one your love": "wonder", "sunshine express": "", "tough talk": "crusaders", "travlin light": "",
  "unquity road": "metheny", viscosity: "johnson", "waltz for a lovely wife": "woods", "a beautiful friendship": "raney", "a smooth one": "christian", "angel eyes": "dennis", aquarius: "dermot", "blame it on my youth": "szarmach", "blue moon": "stewart", "blue skies": "ella",
  "blues by five": "garland", "body and soul": "green", "comes love": "holiday", "comin home baby": "torme", "crepuscule with nellie": "monk", "cry me a river": "ella", elevation: "mulligan", exodus: "gold", fever: "peggy lee",
  "frankie and johnny": "juchem", gemini: "heath", "girl from ipanema": "getz", greensleeves: "england", heaven: "ellington", "high society": "swan", "in the mood": "glenn miller", "it could happen to you": "acordes", laura: "raskin|capel", "memories of you": "monroe",
  "merry christmas baby": "charles", "my ideal": "richard a", "night train": "forrest", people: "streisand", "secret love": "fender", spectacular: "hall", "sweet pea": "shorter|strayhorn", topsy: "basie", "tranes blues": "miles", tristeza: "alcione", "walk dont run": "ventures", walkin: "miles", "work song": "alpert",
};

export const isSameSong = (title: string, credits: string[]) => {
  const writer = SAME[normalize(title).replace(/^the /, "")];
  return writer !== undefined && (writer === "" ? credits.every((credit) => !credit) : credits.some((credit) => new RegExp(`\\b(?:${writer})\\b`).test(normalize(credit))));
};
