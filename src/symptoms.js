/* Panic attack symptoms to work on, shared by the game page (ranking in the exposure room / bench menu) and
 * Create your refuge (the small circles of the refuge home). short: the caption inside a small circle;
 * exercise: an interoceptive exposure that brings on that sensation, read over the refuge before breathing. */
export const SYMPTOMS = [
  {
    id: "heart",
    name: "Pounding / irregular heartbeat",
    short: "Heartbeat",
    exercise: {
      title: "Run on the spot",
      text: "Run on the spot, or up and down the stairs, for about a minute, until you feel your heart beating fast.",
    },
  },
  {
    id: "breath",
    name: "Short / difficult breathing",
    short: "Breathing",
    exercise: {
      title: "Breathe through a straw",
      text: "Pinch your nose and breathe only through a thin straw for about a minute, until breathing feels hard.",
    },
  },
  {
    id: "dizzy",
    name: "Dizziness",
    short: "Dizziness",
    exercise: {
      title: "Spin on a chair",
      text: "Sit on a swivel chair and spin around for about a minute, until you feel dizzy.",
    },
  },
  {
    id: "muscles",
    name: "Trembling / muscle tension",
    short: "Trembling",
    exercise: {
      title: "Hold a plank",
      text: "Hold a plank, or tense all your muscles as hard as you can, for about a minute, until they tremble.",
    },
  },
  {
    id: "hyper",
    name: "Fast breathing (hyperventilation)",
    short: "Fast breathing",
    exercise: {
      title: "Breathe fast",
      text: "Breathe in and out quickly and deeply, about one breath every two seconds, for about a minute.",
    },
  },
  {
    id: "heat",
    name: "Hot flushes / sweating",
    short: "Hot flushes",
    exercise: {
      title: "Warm up",
      text: "Put on a warm jumper and a scarf in a warm room, and stay there for a few minutes, until you feel hot.",
    },
  },
  {
    id: "throat",
    name: "Tight throat",
    short: "Tight throat",
    exercise: {
      title: "Swallow quickly",
      text: "Swallow quickly ten times in a row, or button your collar up tight for a minute.",
    },
  },
  {
    id: "nausea",
    name: "Nausea",
    short: "Nausea",
    exercise: {
      title: "Shake your head",
      text: "Shake your head gently from side to side for about thirty seconds, then look straight ahead.",
    },
  },
  {
    id: "dereal",
    name: "Feeling unreal (derealisation)",
    short: "Unreal",
    exercise: {
      title: "Stare at a dot",
      text: "Stare at a small dot on the wall, or at your face in a mirror, for about two minutes without looking away.",
    },
  },
];
// said after every exercise (the dizziness one on the game page says the same)
export const EXERCISE_AFTER =
  "Stop, stay seated and notice the sensations without trying to make them go away. Breathe slowly: they settle on their own.";
export const EXERCISE_WARNING =
  "These exercises deliberately bring on physical sensations. Do not do them without a doctor's advice if you have a heart condition, asthma or epilepsy, or if you are pregnant. Ideally, practise them with a therapist.";
