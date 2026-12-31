/* ==========================================================================
   ARTHUR.EXE — project dossier content
   --------------------------------------------------------------------------
   Edit the copy and links here. Each card's "Explore" button opens this
   dossier inside the page.

   `links` is optional. Each entry needs a short label and a full https://
   address; the dossier renders a button for every safe link. If `links` is
   omitted, a single "Visit project" button is built from `url` when it is set.

   Factual notes (checked 31 December 2026):
   - AETHER has no public repository or build yet, so only the confirmed
     personal-project description is used.
   - AETRIX copy comes from github.com/AetherRIP/Aetrix_V5.5 and the public
     application at https://aetrix.pages.dev/. Live AI marking is unverified.
   - HORIZON has no public repository or server address to publish; only the
     confirmed community direction is used. Never add server addresses,
     credentials or private infrastructure here.
   ========================================================================== */
window.ARTHUR_PROJECTS = {
  aether: {
    title: "AETHER",
    kicker: "Project I · Technology & engineering",
    lede: "A personal technology and engineering project — part workshop, part notebook.",
    text: "AETHER is my personal technology and engineering project. It is where I try ideas out properly: designing systems, writing code, testing what happens and keeping a record of what I learn. The emphasis is on understanding how the parts fit together rather than adding features for the sake of it. It is still developing, and there is no public build or repository yet — the details here will grow with the work.",
    facts: [
      ["Focus", "Technology & engineering"],
      ["Status", "Personal project · no public build yet"],
      ["Approach", "Learning by building"]
    ],
    tags: ["Technology", "Engineering", "Systems", "Experiments"],
    image: "assets/img/project-aether-800.webp",
    alt: "A luminous lavender spiral galaxy turning in deep space.",
    url: ""
  },

  aetrix: {
    title: "AETRIX",
    kicker: "Project II · AI & education",
    lede: "An AI-assisted mathematics marking platform that keeps every mark explainable.",
    text: "AETRIX explores what marking looks like when the reasoning stays visible. It ingests exam papers and mark schemes, turns a scheme into an approved, locked question blueprint, and tracks each script as a job. Marks stay tied to a criterion, mathematics is checked symbolically where a question allows it, and uncertainty goes to a person instead of becoming a silent zero. Teacher overrides keep the original mark, the reason and the reviewer in the audit trail. The public app uses React and TanStack Start, with a FastAPI engine and PostgreSQL behind it. It is pre-release: live AI marking is unverified, and no marking-accuracy figure is claimed.",
    facts: [
      ["Status", "Pre-release · live marking unverified"],
      ["Stack", "React · FastAPI · PostgreSQL"],
      ["Live app", "aetrix.pages.dev"],
      ["Source", "AetherRIP/Aetrix_V5.5"]
    ],
    tags: ["AI", "Education", "Mathematics", "FastAPI", "React", "Human review"],
    image: "assets/img/project-aetrix-800.webp",
    alt: "A violet-lit computer workspace at night with a monitor showing abstract code and a neural constellation.",
    url: "https://aetrix.pages.dev/",
    links: [
      ["Open AETRIX", "https://aetrix.pages.dev/"],
      ["Source on GitHub", "https://github.com/AetherRIP/Aetrix_V5.5"]
    ]
  },

  horizon: {
    title: "HORIZON",
    kicker: "Project III · Minecraft & community",
    lede: "A Minecraft community built around shared play.",
    text: "HORIZON is my Minecraft community and server project. The idea is simple: a shared world that stays close to vanilla, where people can build, explore, survive and take part in events together. Running it is part of the point — keeping the infrastructure healthy, planning things for a community and making a place people want to return to. Server details and availability are not published on this site.",
    facts: [
      ["Status", "Community project"],
      ["Platform", "Minecraft · mostly vanilla"],
      ["Focus", "Building, survival, exploration, shared events"]
    ],
    tags: ["Minecraft", "Community", "Survival", "Building", "Exploration"],
    image: "assets/img/project-horizon-800.webp",
    alt: "A violet city skyline at dusk with a tall spire and reflections on calm water.",
    url: ""
  }
};
