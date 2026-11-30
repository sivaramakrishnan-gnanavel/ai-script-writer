const sampleDate = Date.UTC(2026, 10, 18, 10, 0);

const examples = [
  {
    id: "sample-last-platform",
    title: "The Last Platform",
    kind: "Short film",
    poster: 0,
    scenes: [
      {
        heading: "EXT. COIMBATORE STATION – PLATFORM 3 – DAWN",
        props: "Train ticket, lunch bag, paper cups",
        narration: [
          "Open on Platform 3 just before sunrise. Meera has ten minutes to catch the Chennai train. Father follows her with the blue lunch bag she left on the kitchen table.",
          "Meera folds the ticket because she needs something to do with her hands. Father asks her to call when she reaches. She notices he has already bought two coffees, even though he usually never buys one for himself.",
          "Keep the small exchange about coffee. Neither of them says they will miss each other yet. We hear the train approaching at the end of the scene.",
        ],
        lines: [
          ["act", "Meera folds her ticket into quarters. Father sets a blue lunch bag beside her feet and offers one of two paper cups."],
          ["char", "MEERA"],
          ["dlg", "Since when do you buy two?"],
          ["char", "FATHER"],
          ["dlg", "Since you started missing breakfast."],
          ["act", "She takes the cup. A train horn sounds beyond the footbridge."],
        ],
      },
      {
        heading: "INT. TRAIN CARRIAGE – DAWN",
        props: "Lunch bag, photograph, two spoons",
        narration: [
          "The guard raises the flag. Father passes the lunch bag through the window after Meera has already boarded.",
          "She opens it as the carriage pulls out. Put the old photograph on top. On the back, Father has written the date of their first trip. The photograph tells us why he came to the station so early.",
          "Finish on the two spoons knocking together. Meera calls Father instead of waiting until she gets to Chennai. The last line is an invitation to come next time.",
        ],
        lines: [
          ["act", "Father pushes the lunch bag through the open window as the guard lifts the flag. The carriage pulls away."],
          ["act", "Inside the bag, Meera finds an old photograph of the two of them on the same platform. Father has written the date on the back."],
          ["act", "Two spoons knock together at the bottom of the bag. Meera takes out her phone and calls."],
          ["char", "MEERA"],
          ["dlg", "Next time, you’re coming with me."],
        ],
      },
    ],
    review: [
      { scene: 0, line: 0, original: "Meera waits nervously for the train.", note: "Show what she is feeling through the ticket and how she handles it." },
      { scene: 1, line: 2, original: "Meera thinks about home.", note: "Use the two spoons to motivate the call. Keep the beat visible and audible." },
    ],
  },
  {
    id: "sample-morning-filter",
    title: "Morning Filter",
    kind: "Creator video",
    poster: 1,
    scenes: [
      {
        heading: "EXT. LAKSHMI COFFEE STALL – EARLY MORNING",
        props: "Steel tumbler, davara, handwritten opening-hours board",
        narration: [
          "We need a short video the shop can post before the weekend. Start with the first coffee of the morning. Use real stall sound and do not bring in music over the pour.",
          "Lakshmi pours the coffee into a steel tumbler. A regular walks up and asks if she is open. Keep her answer short and natural, as if he were asking on any weekday.",
          "Show the stall name without stopping on a logo. End the opening beat with the tumbler landing on the counter.",
        ],
        lines: [
          ["act", "Steam rises as Lakshmi pours coffee from a davara into a steel tumbler. The handwritten board reads LAKSHMI COFFEE."],
          ["char", "REGULAR"],
          ["dlg", "First one ready?"],
          ["char", "LAKSHMI"],
          ["dlg", "This one’s yours."],
          ["act", "She sets the tumbler on the counter. Keep the sound of steel meeting wood."],
        ],
      },
      {
        heading: "EXT. LAKSHMI COFFEE STALL – COUNTER – MORNING",
        props: "Opening-hours board, steel tumbler",
        narration: [
          "We have room for one final detail. Show the opening hours on the board while the regular picks up the tumbler.",
          "End on Lakshmi talking directly to the person in front of her. She should say that the stall opens at six. Use that line as the caption too.",
          "The deliverable is a short shooting script the editor and stall owner can review together before filming.",
        ],
        lines: [
          ["act", "The regular lifts the tumbler. Behind it, the opening-hours board comes into focus: 6 A.M. DAILY."],
          ["char", "LAKSHMI"],
          ["dlg", "We open at six. See you tomorrow."],
          ["act", "Hold the board long enough to read, then cut on the sound of the next pour."],
        ],
      },
    ],
    review: [
      { scene: 0, line: 0, original: "Wide shot of the shop as the sun rises.", note: "Open with the pour so viewers see what the video is about immediately." },
      { scene: 1, line: 2, original: "Come by any time!", note: "Give viewers the actual opening time and confirm it matches the board." },
    ],
  },
];

function sceneBlocks(scene) {
  return [["slug", scene.heading], ...scene.lines];
}

export function sampleProjects(toHTML) {
  return examples.map(({ scenes, review, ...project }) => {
    const screenplay = scenes.flatMap(sceneBlocks);
    const firstDraft = screenplay.map((line) => [...line]);
    const comments = review.map(({ scene, line, original, note }, index) => {
      const i = scenes.slice(0, scene).reduce((count, entry) => count + entry.lines.length + 1, 0) + 1 + line;
      firstDraft[i][1] = original;
      return {
        id: `sample-note-${index + 1}`, fmt: "Screenplay", i, quote: original,
        text: note, sugg: screenplay[i][1], status: "resolved", at: sampleDate + index * 60000,
      };
    });
    const dialogue = scenes.flatMap(({ heading, lines }) => [
      ["slug", heading], ...lines.filter(([kind]) => kind === "char" || kind === "dlg"),
    ]);
    const breakdown = scenes.flatMap(({ heading, props, lines }, index) => [
      ["slug", `SCENE ${index + 1} — ${heading}`],
      ["act", `Characters: ${[...new Set(lines.filter(([kind]) => kind === "char").map(([, name]) => name))].join(", ")}`],
      ["act", `Props: ${props}`],
      ...lines.filter(([kind]) => kind === "act"),
    ]);
    const render = (lines) => toHTML(lines.map(([k, text]) => ({ k, text })));
    const docs = {
      Screenplay: render(screenplay),
      "Character dialogue": render(dialogue),
      "Scene breakdown": render(breakdown),
    };
    const versions = [
      { at: sampleDate, docs: { ...docs, Screenplay: render(firstDraft) } },
      { at: sampleDate + 3600000, docs: { ...docs } },
    ];
    const reports = versions.flatMap(({ docs: snapshot }, index) =>
      Object.entries(snapshot).map(([fmt, html]) => ({
        fmt, html, original: true, lang: "English", ver: index + 1,
      })),
    );
    return {
      ...project,
      sample: true, type: "film", language: "English", step: 4, done: { n: 1, i: 1, r: 1 },
      turns: scenes.flatMap(({ narration }, scene) =>
        narration.map((text, turn) => ({ t: scene * 60 + turn * 18, text })),
      ),
      locations: Object.fromEntries(scenes.map(({ heading }, index) => [index, heading])),
      drafts: {}, notes: {}, docs, versions, comments, reports,
    };
  });
}
