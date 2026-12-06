window.BINGO_PROMPTS = {
  career: [
    "Has worked in more than one function.",
    "Has worked on a cross-country or global project.",
    "Has made an unexpected career move.",
    "Has learned a new skill in the past six months.",
    "Is currently mentoring or being mentored.",
    "Had a first job very different from their role today.",
    "Has taken on a stretch assignment.",
    "Has worked at J&J for more than five years.",
    "Is curious about a role outside their current function.",
    "Can share one career lesson in a single sentence.",
  ],
  collaboration: [
    "Has recently helped a colleague succeed.",
    "Enjoys presenting to a group.",
    "Prefers brainstorming before making a plan.",
    "Is good at turning ideas into action.",
    "Has learned something valuable from a failure.",
    "Has received career advice that changed their perspective.",
    "Uses a different approach from you to solve problems.",
    "Has a work superpower different from yours.",
    "Has collaborated with someone in this room before.",
    "Is someone you have never spoken with before.",
  ],
  fun: [
    "Loves coffee more than tea.",
    "Enjoys watching movies.",
    "Likes jogging or outdoor walking.",
    "Reads books regularly.",
    "Enjoys taking photos.",
    "Likes trying new foods.",
    "Prefers sweet snacks over salty snacks.",
    "Is a night owl.",
    "Has lived in more than one city or country.",
    "Speaks more than one language.",
    "Has a pet at home.",
    "Has learned to play a musical instrument.",
    "Has been to a live concert.",
    "Has been camping.",
    "Has made a handmade gift for someone.",
    "Has a hidden talent.",
    "Has a hobby you would like to try.",
    "Has visited a place on your travel wish list.",
  ],
  observable: [
    "Is wearing a watch.",
    "Is wearing glasses.",
    "Is wearing something with a logo or pattern.",
    "Is holding a notebook or folder.",
    "Is wearing an accessory.",
  ],
  leaders: [
    {
      text: "Has heard from Lindsay about one capability future leaders should start building now.",
      leader: "Lindsay",
    },
    {
      text: "Has heard from George about one career lesson he wishes he had learned earlier.",
      leader: "George",
    },
  ],
};

window.createBingoCard = function createBingoCard() {
  const pick = (items, count) => {
    const shuffled = [...items].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, count);
  };

  const prompts = window.BINGO_PROMPTS;
  const card = [
    ...pick(prompts.career, 3).map((text) => ({ text, category: "career" })),
    ...pick(prompts.collaboration, 3).map((text) => ({ text, category: "collaboration" })),
    ...pick(prompts.fun, 3).map((text) => ({ text, category: "fun" })),
  ];

  if (Math.random() < 0.45) {
    const replacement = 6 + Math.floor(Math.random() * 3);
    card[replacement] = {
      text: pick(prompts.observable, 1)[0],
      category: "observable",
    };
  }

  if (Math.random() < 0.12) {
    const replacement = Math.floor(Math.random() * 8);
    const leader = pick(prompts.leaders, 1)[0];
    card[replacement] = {
      text: leader.text,
      category: "leader",
      leader: leader.leader,
    };
  }

  return card.sort(() => Math.random() - 0.5);
};
