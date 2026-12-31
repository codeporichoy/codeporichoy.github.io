import { withMermaid } from 'vitepress-plugin-mermaid'

const site = 'https://codeporichoy.github.io/'

export default withMermaid({
  lang: 'bn',
  title: 'কোড পরিচয়',
  description: 'কোড পরিচয় (CodePorichoy): বাংলায় সফটওয়্যার ইঞ্জিনিয়ারিং শেখার বিনামূল্যের বই, শুরু থেকে expert level পর্যন্ত। Python, Backend, DevOps, System Design থেকে AI Engineering।',
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/logo.svg' }],
    ['meta', { name: 'theme-color', content: '#07382c' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: 'কোড পরিচয়' }],
    ['meta', { property: 'og:locale', content: 'bn_BD' }],
    ['meta', { property: 'og:image', content: `${site}og.png` }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }]
  ],
  transformHead: ({ title, description }) => [
    ['meta', { property: 'og:title', content: title }],
    ['meta', { property: 'og:description', content: description }]
  ],
  sitemap: { hostname: site },
  markdown: {
    attrs: {
      disable: true
    },
    config: (md) => {
      // VitePress shows the [title] of a code block only inside a code group. The books use it
      // everywhere: [আউটপুট], [চালাবেন না], file names.
      const fence = md.renderer.rules.fence!
      md.renderer.rules.fence = (tokens, idx, options, env, self) => {
        const title = /^\S+\s+\[(.+)\]\s*$/.exec(tokens[idx].info)?.[1]
        const html = fence(tokens, idx, options, env, self)
        return title ? `<div class="code-title${title === 'tsc' ? ' wrap' : ''}"><span>${md.utils.escapeHtml(title)}</span>${html}</div>` : html
      }
    }
  },
  vite: {
    // Without this the dev server serves mermaid's CommonJS dependencies as-is and every page is blank.
    optimizeDeps: { include: ['mermaid'] }
  },
  themeConfig: {
    logo: '/logo.svg',
    search: {
      provider: 'local',
      options: {
        // Leave code blocks out of the index: they make the first search slow.
        _render: (src, env, md) => md.render(src.replace(/^[ \t]*```[^\n]*\n[\s\S]*?^[ \t]*```[ \t]*$/gm, ''), env),
        translations: {
          button: { buttonText: 'খুঁজুন', buttonAriaLabel: 'খুঁজুন' },
          modal: {
            noResultsText: 'কিছু পাওয়া যায়নি:',
            resetButtonTitle: 'মুছুন',
            footer: { selectText: 'খুলুন', navigateText: 'উপর-নিচ', closeText: 'বন্ধ' }
          }
        }
      }
    },
    outline: { level: [2, 3], label: 'এই অধ্যায়ে' },
    docFooter: { prev: 'আগের অধ্যায়', next: 'পরের অধ্যায়' },
    sidebarMenuLabel: 'সূচিপত্র',
    returnToTopLabel: 'উপরে যান',
    darkModeSwitchLabel: 'থিম',
    nav: [
      {
        text: 'Languages',
        items: [
          { text: 'Python', link: '/python/' },
          { text: 'Node.js', link: '/nodejs/' },
          { text: 'TypeScript', link: '/typescript/' }
        ]
      },
      {
        text: 'Backend',
        items: [
          { text: 'Backend Guide', link: '/backend/' },
          { text: 'Database', link: '/database/' },
          { text: 'Django', link: '/django/' },
          { text: 'FastAPI', link: '/fastapi/' },
          { text: 'DRF', link: '/django-rest-framework/' }
        ]
      },
      {
        text: 'DevOps',
        items: [
          { text: 'Git', link: '/git/' },
          { text: 'Docker', link: '/docker/' },
          { text: 'Kafka', link: '/kafka/' },
          { text: 'RabbitMQ', link: '/rabbitmq/' }
        ]
      },
      {
        text: 'Design',
        items: [
          { text: 'System Design', link: '/system-design/' },
          { text: 'Architecture', link: '/solution-architecture/' },
          { text: 'Design Patterns', link: '/design-patterns/' }
        ]
      },
      {
        text: 'CS',
        items: [
          { text: 'Operating System', link: '/os/' },
          { text: 'Networking', link: '/networking/' },
          { text: 'DSA', link: '/dsa/' }
        ]
      },
      {
        text: 'AI',
        items: [
          { text: 'AI Roadmap', link: '/ai-engineering/' },
          { text: 'AI Engineer', link: '/ai-engineer/' },
          { text: 'AI Agent Engineer', link: '/ai-agent-engineer/' },
          { text: 'Harness Engineer', link: '/harness-engineer/' },
          { text: 'Voice AI Engineer', link: '/voice-ai-engineer/' },
          { text: 'AI Architect', link: '/ai-architect/' },
          { text: 'LLM Engineer', link: '/llm-engineer/' },
          { text: 'LLM Inference Engineer', link: '/llm-inference-engineer/' },
          { text: 'Gen AI Engineer', link: '/genai-engineer/' },
          { text: 'MLOps Engineer', link: '/mlops-engineer/' },
          { text: 'Forward Deployed Engineer', link: '/forward-deployed-engineer/' },
          { text: 'ML Engineer', link: '/ml-engineer/' },
          { text: 'Deep Learning Engineer', link: '/deep-learning-engineer/' }
        ]
      },
      { text: 'Management', link: '/project-management/' }
    ],
    sidebar: {
      '/project-management/': [
        {
          text: 'Project Management Roadmap',
          collapsed: false,
          items: [
            { text: '📖 Project Management Roadmap: শূন্য থেকে expert', link: '/project-management/' }
          ]
        },
        {
          text: 'আট ধাপ',
          collapsed: false,
          items: [
            { text: 'ধাপ ১: শুরু করা', link: '/project-management/start' },
            { text: 'ধাপ ২: পরিকল্পনা', link: '/project-management/planning' },
            { text: 'ধাপ ৩: Agile, Scrum ও Kanban', link: '/project-management/agile' },
            { text: 'ধাপ ৪: চালানো ও নিয়ন্ত্রণ', link: '/project-management/control' },
            { text: 'ধাপ ৫: মানুষ', link: '/project-management/people' },
            { text: 'ধাপ ৬: Software project', link: '/project-management/software' },
            { text: 'ধাপ ৭: Tool ও AI', link: '/project-management/tools-ai' },
            { text: 'ধাপ ৮: Program, portfolio ও expert স্তর', link: '/project-management/expert' }
          ]
        },
        {
          text: 'হাতের কাছে',
          collapsed: false,
          items: [
            { text: 'তৈরি template', link: '/project-management/templates' },
            { text: 'অনুশীলনের সিঁড়ি', link: '/project-management/practice' },
            { text: 'পেশা, certificate ও interview', link: '/project-management/career' },
            { text: 'বই, ফ্রি কোর্স ও সূত্র', link: '/project-management/resources' }
          ]
        }
      ],
      '/ai-engineer/': [
        {
          text: 'AI Engineer',
          collapsed: false,
          items: [
            { text: '📖 বই পরিচিতি ও সূচিপত্র', link: '/ai-engineer/' }
          ]
        },
        {
          text: 'Part 1: শুরু',
          collapsed: false,
          items: [
            { text: '১. প্রথম AI app, নিজের computer-এ', link: '/ai-engineer/first-app' },
            { text: '২. LLM কীভাবে কাজ করে', link: '/ai-engineer/how-llm-works' },
            { text: '৩. Token, context window ও বিল', link: '/ai-engineer/tokens' },
            { text: '৪. কথোপকথন: model কিছু মনে রাখে না', link: '/ai-engineer/messages' },
            { text: '৫. Streaming: প্রথম শব্দ দ্রুত', link: '/ai-engineer/streaming' },
            { text: '৬. Timeout, retry ও বিকল্প', link: '/ai-engineer/reliability' },
            { text: '৭. Model বাছা', link: '/ai-engineer/choosing-models' },
            { text: 'Part 1 রিভিশন', link: '/ai-engineer/part1-review' }
          ]
        },
        {
          text: 'Part 2: Prompt ও Context',
          collapsed: true,
          items: [
            { text: '৮. ভালো prompt লেখা', link: '/ai-engineer/prompting' },
            { text: '৯. উদাহরণ দেখানো ও কাজ ভাগ করা', link: '/ai-engineer/examples-chaining' },
            { text: '১০. ভাবতে দেওয়া: reasoning', link: '/ai-engineer/reasoning' },
            { text: '১১. Structured output ও Pydantic', link: '/ai-engineer/structured-output' },
            { text: '১২. লেখা থেকে তথ্য তোলা', link: '/ai-engineer/extraction' },
            { text: '১৩. Context engineering', link: '/ai-engineer/context-engineering' },
            { text: '১৪. Prompt-ও code: version ও test', link: '/ai-engineer/prompt-versions' },
            { text: 'Part 2 রিভিশন', link: '/ai-engineer/part2-review' }
          ]
        },
        {
          text: 'Part 3: খোঁজা',
          collapsed: true,
          items: [
            { text: '১৫. Embedding: অর্থকে সংখ্যা বানানো', link: '/ai-engineer/embeddings' },
            { text: '১৬. Vector search', link: '/ai-engineer/vector-search' },
            { text: '১৭. PostgreSQL ও pgvector', link: '/ai-engineer/pgvector' },
            { text: '১৮. Chunking: লেখা টুকরো করা', link: '/ai-engineer/chunking' },
            { text: '১৯. PDF, টেবিল ও নোংরা document', link: '/ai-engineer/documents' },
            { text: '২০. Hybrid search: অর্থ ও শব্দ একসাথে', link: '/ai-engineer/hybrid-search' },
            { text: '২১. Rerank ও filter', link: '/ai-engineer/reranking' },
            { text: 'Part 3 রিভিশন', link: '/ai-engineer/part3-review' }
          ]
        },
        {
          text: 'Part 4: RAG',
          collapsed: true,
          items: [
            { text: '২২. প্রথম RAG', link: '/ai-engineer/rag' },
            { text: '২৩. উদ্ধৃতি ও "জানি না"', link: '/ai-engineer/grounding' },
            { text: '২৪. প্রশ্ন গুছিয়ে নেওয়া', link: '/ai-engineer/query-rewriting' },
            { text: '২৫. Index তাজা রাখা ও অনুমতি', link: '/ai-engineer/index-updates' },
            { text: '২৬. Advanced RAG: কখন লাগে, কখন না', link: '/ai-engineer/advanced-rag' },
            { text: 'Part 4 রিভিশন', link: '/ai-engineer/part4-review' }
          ]
        },
        {
          text: 'Part 5: Evals',
          collapsed: true,
          items: [
            { text: '২৭. Eval set বানানো', link: '/ai-engineer/eval-sets' },
            { text: '২৮. খোঁজা মাপা', link: '/ai-engineer/retrieval-metrics' },
            { text: '২৯. LLM as a judge', link: '/ai-engineer/llm-judge' },
            { text: '৩০. ভুল পড়া: error analysis', link: '/ai-engineer/error-analysis' },
            { text: '৩১. CI-তে eval, A/B ও feedback', link: '/ai-engineer/eval-ci' },
            { text: 'Part 5 রিভিশন', link: '/ai-engineer/part5-review' }
          ]
        },
        {
          text: 'Part 6: Tool ও Agent',
          collapsed: true,
          items: [
            { text: '৩২. Tool calling', link: '/ai-engineer/tool-calling' },
            { text: '৩৩. Agent loop', link: '/ai-engineer/agent-loop' },
            { text: '৩৪. MCP: tool-এর সাধারণ ভাষা', link: '/ai-engineer/mcp' },
            { text: '৩৫. Memory', link: '/ai-engineer/memory' },
            { text: '৩৬. Workflow, agent ও মানুষের অনুমতি', link: '/ai-engineer/workflows' },
            { text: '৩৭. Framework: LangChain, LangGraph ও অন্যরা', link: '/ai-engineer/frameworks' },
            { text: 'Part 6 রিভিশন', link: '/ai-engineer/part6-review' }
          ]
        },
        {
          text: 'Part 7: Production',
          collapsed: true,
          items: [
            { text: '৩৮. AI API: FastAPI ও SSE', link: '/ai-engineer/api' },
            { text: '৩৯. Prompt injection ও guardrail', link: '/ai-engineer/prompt-injection' },
            { text: '৪০. Trace, log ও খরচের খাতা', link: '/ai-engineer/observability' },
            { text: '৪১. খরচ ও গতি: cache, routing', link: '/ai-engineer/cost-latency' },
            { text: '৪২. ভিড় সামলানো: queue, সীমা, batch', link: '/ai-engineer/scaling' },
            { text: '৪৩. ছবি বোঝা: multimodal', link: '/ai-engineer/multimodal' },
            { text: '৪৪. Fine-tuning কখন, কখন না', link: '/ai-engineer/fine-tuning' },
            { text: '৪৫. চালু করা: Docker, চাবি ও গোপনীয়তা', link: '/ai-engineer/deploy' },
            { text: 'Part 7 রিভিশন', link: '/ai-engineer/part7-review' }
          ]
        },
        {
          text: 'Part 8: Project ও Interview',
          collapsed: true,
          items: [
            { text: '৪৬. Project: support সহকারী', link: '/ai-engineer/project-support' },
            { text: '৪৭. Project: চালান পড়ার যন্ত্র', link: '/ai-engineer/project-invoice' },
            { text: '৪৮. Project: database-কে বাংলায় প্রশ্ন', link: '/ai-engineer/project-text2sql' },
            { text: '৪৯. AI system design', link: '/ai-engineer/system-design' },
            { text: '৫০. Interview: প্রশ্ন ও উত্তর', link: '/ai-engineer/interview' }
          ]
        }
      ],
      '/ai-engineering/': [
        {
          text: 'AI Roadmap',
          collapsed: false,
          items: [
            { text: '📖 AI Roadmap: আপনার role, আপনার পথ', link: '/ai-engineering/' },
            { text: 'সবার ভিত্তি: যে role-ই নিন', link: '/ai-engineering/roadmap-core' },
            { text: 'Project-এর সিঁড়ি', link: '/ai-engineering/roadmap-projects' },
            { text: 'ফ্রি কোর্স, paper ও সূত্র', link: '/ai-engineering/roadmap-resources' },
            { text: 'AI Security ও Red Team Engineer', link: '/ai-engineering/role-ai-security' }
          ]
        },
        {
          text: 'বারোটি বই',
          collapsed: false,
          items: [
            { text: 'AI Engineer', link: '/ai-engineer/' },
            { text: 'AI Agent Engineer', link: '/ai-agent-engineer/' },
            { text: 'Harness Engineer', link: '/harness-engineer/' },
            { text: 'Voice AI Engineer', link: '/voice-ai-engineer/' },
            { text: 'AI Architect', link: '/ai-architect/' },
            { text: 'LLM Engineer', link: '/llm-engineer/' },
            { text: 'LLM Inference Engineer', link: '/llm-inference-engineer/' },
            { text: 'Gen AI Engineer', link: '/genai-engineer/' },
            { text: 'MLOps Engineer', link: '/mlops-engineer/' },
            { text: 'Forward Deployed Engineer', link: '/forward-deployed-engineer/' },
            { text: 'ML Engineer', link: '/ml-engineer/' },
            { text: 'Deep Learning Engineer', link: '/deep-learning-engineer/' }
          ]
        },
        {
          text: 'হাতে-কলমে Guide',
          collapsed: false,
          items: [
            { text: '01. Python for AI & Async', link: '/ai-engineering/01-python-async' },
            { text: '02. LLM Core & Prompting', link: '/ai-engineering/02-llm-core-prompting' },
            { text: '03. LangChain & LlamaIndex', link: '/ai-engineering/03-langchain-llamaindex' },
            { text: '04. Advanced RAG & Vector DBs', link: '/ai-engineering/04-advanced-rag' },
            { text: '05. Open-Source LLMs & Fine-Tuning', link: '/ai-engineering/05-finetuning-local-llms' },
            { text: '06. Agentic AI & LangGraph', link: '/ai-engineering/06-agentic-langgraph' },
            { text: '07. Enterprise AI Automation', link: '/ai-engineering/07-enterprise-automation' },
            { text: '08. Production AI & LLMOps', link: '/ai-engineering/08-production-llmops' }
          ]
        }
      ],
      '/ai-agent-engineer/': [
        {
          text: 'AI Agent Engineer',
          collapsed: false,
          items: [
            { text: '📖 বই পরিচিতি ও সূচিপত্র', link: '/ai-agent-engineer/' }
          ]
        },
        {
          text: 'Part 1: নিজের হাতে agent',
          collapsed: false,
          items: [
            { text: '১. প্রথম agent, framework ছাড়া', link: '/ai-agent-engineer/first-agent' },
            { text: '২. Agent কখন লাগে, কখন না', link: '/ai-agent-engineer/when-agent' },
            { text: '৩. Function থেকে tool', link: '/ai-agent-engineer/toolkit' },
            { text: '৪. পুরো loop, আর নকল model', link: '/ai-agent-engineer/the-loop' },
            { text: '৫. থামতে জানা: সীমা ও budget', link: '/ai-agent-engineer/limits' },
            { text: '৬. ভুলকে তথ্য বানানো', link: '/ai-agent-engineer/errors' },
            { text: '৭. আগে পরিকল্পনা, পরে কাজ', link: '/ai-agent-engineer/planning' },
            { text: '৮. "হয়ে গেছে" নয়, প্রমাণ', link: '/ai-agent-engineer/self-check' },
            { text: 'Part 1 রিভিশন', link: '/ai-agent-engineer/part1-review' }
          ]
        },
        {
          text: 'Part 2: Tool ও protocol',
          collapsed: true,
          items: [
            { text: '৯. ভালো tool বানানো', link: '/ai-agent-engineer/tool-design' },
            { text: '১০. Tool-এর ফল ছোট রাখা', link: '/ai-agent-engineer/tool-results' },
            { text: '১১. অনেক tool: খুঁজে নেওয়া', link: '/ai-agent-engineer/many-tools' },
            { text: '১২. MCP server, login-সহ', link: '/ai-agent-engineer/mcp-server' },
            { text: '১৩. MCP client: অচেনা server সামলানো', link: '/ai-agent-engineer/mcp-client' },
            { text: '১৪. Code চালানো agent ও sandbox', link: '/ai-agent-engineer/code-sandbox' },
            { text: '১৫. Browser ও computer চালানো', link: '/ai-agent-engineer/browser' },
            { text: '১৬. A2A: agent থেকে agent', link: '/ai-agent-engineer/a2a' },
            { text: 'Part 2 রিভিশন', link: '/ai-agent-engineer/part2-review' }
          ]
        },
        {
          text: 'Part 3: Context ও Memory',
          collapsed: true,
          items: [
            { text: '১৭. Context-এর ভিড় মাপা', link: '/ai-agent-engineer/context-budget' },
            { text: '১৮. Compaction: পুরোনো কথা গোটানো', link: '/ai-agent-engineer/compaction' },
            { text: '১৯. ফাইলে অগ্রগতি লেখা', link: '/ai-agent-engineer/progress-files' },
            { text: '২০. Skill: দরকারে পড়া', link: '/ai-agent-engineer/skills' },
            { text: '২১. দীর্ঘমেয়াদি memory', link: '/ai-agent-engineer/long-memory' },
            { text: '২২. বদলানো, মোছা ও ভোলা', link: '/ai-agent-engineer/forgetting' },
            { text: 'Part 3 রিভিশন', link: '/ai-agent-engineer/part3-review' }
          ]
        },
        {
          text: 'Part 4: Workflow ও টিকে থাকা',
          collapsed: true,
          items: [
            { text: '২৩. পাঁচটি workflow-এর গড়ন', link: '/ai-agent-engineer/patterns' },
            { text: '২৪. নিজের ছোট graph', link: '/ai-agent-engineer/own-graph' },
            { text: '২৫. LangGraph: থামা ও আবার চলা', link: '/ai-agent-engineer/langgraph' },
            { text: '২৬. মাঝপথে মরলেও কাজ বাঁচে', link: '/ai-agent-engineer/durable' },
            { text: '২৭. মানুষের অনুমতি', link: '/ai-agent-engineer/approval' },
            { text: '২৮. লম্বা কাজ: queue, সময়সূচি, বাতিল', link: '/ai-agent-engineer/background' },
            { text: 'Part 4 রিভিশন', link: '/ai-agent-engineer/part4-review' }
          ]
        },
        {
          text: 'Part 5: একাধিক agent',
          collapsed: true,
          items: [
            { text: '২৯. একটি agent, না কয়েকটি?', link: '/ai-agent-engineer/one-or-many' },
            { text: '৩০. Subagent: আলাদা টেবিলে কাজ', link: '/ai-agent-engineer/subagents' },
            { text: '৩১. Router ও handoff', link: '/ai-agent-engineer/handoff' },
            { text: '৩২. একসাথে কয়েকজন', link: '/ai-agent-engineer/parallel-agents' },
            { text: '৩৩. দলের ভুল ও তার ওষুধ', link: '/ai-agent-engineer/team-failures' },
            { text: 'Part 5 রিভিশন', link: '/ai-agent-engineer/part5-review' }
          ]
        },
        {
          text: 'Part 6: মাপা ও উন্নতি',
          collapsed: true,
          items: [
            { text: '৩৪. পরীক্ষার জন্য নকল জগৎ', link: '/ai-agent-engineer/fake-world' },
            { text: '৩৫. Agent eval: ফল ও পথ', link: '/ai-agent-engineer/agent-evals' },
            { text: '৩৬. একই কাজ বহুবার', link: '/ai-agent-engineer/many-trials' },
            { text: '৩৭. Trace পড়া', link: '/ai-agent-engineer/traces' },
            { text: '৩৮. ভুল থেকে উন্নতি', link: '/ai-agent-engineer/improving' },
            { text: 'Part 6 রিভিশন', link: '/ai-agent-engineer/part6-review' }
          ]
        },
        {
          text: 'Part 7: নিরাপদে চালু করা',
          collapsed: true,
          items: [
            { text: '৩৯. অনুমতি ও ক্ষমতা', link: '/ai-agent-engineer/permissions' },
            { text: '৪০. Agent-এর ওপর prompt injection', link: '/ai-agent-engineer/injection' },
            { text: '৪১. খরচ ও গতি', link: '/ai-agent-engineer/cost-speed' },
            { text: '৪২. Agent-কে service বানানো', link: '/ai-agent-engineer/serving' },
            { text: '৪৩. ধাপে ধাপে চালু ও বন্ধের বোতাম', link: '/ai-agent-engineer/launch' },
            { text: 'Part 7 রিভিশন', link: '/ai-agent-engineer/part7-review' }
          ]
        },
        {
          text: 'Part 8: Project ও Interview',
          collapsed: true,
          items: [
            { text: '৪৪. Project: ছোট coding agent', link: '/ai-agent-engineer/project-coding' },
            { text: '৪৫. Project: গবেষণা agent', link: '/ai-agent-engineer/project-research' },
            { text: '৪৬. Project: স্মৃতিওয়ালা সহকারী', link: '/ai-agent-engineer/project-assistant' },
            { text: '৪৭. Agent system design', link: '/ai-agent-engineer/agent-design' },
            { text: '৪৮. Interview: প্রশ্ন ও উত্তর', link: '/ai-agent-engineer/interview' }
          ]
        }
      ],
      '/harness-engineer/': [
        {
          text: 'Harness Engineer',
          collapsed: false,
          items: [
            { text: '📖 পুরো পথ', link: '/harness-engineer/' }
          ]
        },
        {
          text: 'আগে পড়ুন',
          collapsed: false,
          items: [
            { text: 'AI Roadmap', link: '/ai-engineering/' },
            { text: 'সবার ভিত্তি', link: '/ai-engineering/roadmap-core' }
          ]
        },
        {
          text: 'অন্য AI বই',
          collapsed: true,
          items: [
            { text: 'AI Engineer', link: '/ai-engineer/' },
            { text: 'AI Agent Engineer', link: '/ai-agent-engineer/' },
            { text: 'Voice AI Engineer', link: '/voice-ai-engineer/' },
            { text: 'AI Architect', link: '/ai-architect/' },
            { text: 'LLM Engineer', link: '/llm-engineer/' },
            { text: 'LLM Inference Engineer', link: '/llm-inference-engineer/' },
            { text: 'Gen AI Engineer', link: '/genai-engineer/' },
            { text: 'MLOps Engineer', link: '/mlops-engineer/' },
            { text: 'Forward Deployed Engineer', link: '/forward-deployed-engineer/' },
            { text: 'ML Engineer', link: '/ml-engineer/' },
            { text: 'Deep Learning Engineer', link: '/deep-learning-engineer/' }
          ]
        }
      ],
      '/voice-ai-engineer/': [
        {
          text: 'Voice AI Engineer',
          collapsed: false,
          items: [
            { text: '📖 পুরো পথ', link: '/voice-ai-engineer/' }
          ]
        },
        {
          text: 'আগে পড়ুন',
          collapsed: false,
          items: [
            { text: 'AI Roadmap', link: '/ai-engineering/' },
            { text: 'সবার ভিত্তি', link: '/ai-engineering/roadmap-core' }
          ]
        },
        {
          text: 'অন্য AI বই',
          collapsed: true,
          items: [
            { text: 'AI Engineer', link: '/ai-engineer/' },
            { text: 'AI Agent Engineer', link: '/ai-agent-engineer/' },
            { text: 'Harness Engineer', link: '/harness-engineer/' },
            { text: 'AI Architect', link: '/ai-architect/' },
            { text: 'LLM Engineer', link: '/llm-engineer/' },
            { text: 'LLM Inference Engineer', link: '/llm-inference-engineer/' },
            { text: 'Gen AI Engineer', link: '/genai-engineer/' },
            { text: 'MLOps Engineer', link: '/mlops-engineer/' },
            { text: 'Forward Deployed Engineer', link: '/forward-deployed-engineer/' },
            { text: 'ML Engineer', link: '/ml-engineer/' },
            { text: 'Deep Learning Engineer', link: '/deep-learning-engineer/' }
          ]
        }
      ],
      '/ai-architect/': [
        {
          text: 'AI Architect',
          collapsed: false,
          items: [
            { text: '📖 পুরো পথ', link: '/ai-architect/' }
          ]
        },
        {
          text: 'আগে পড়ুন',
          collapsed: false,
          items: [
            { text: 'AI Roadmap', link: '/ai-engineering/' },
            { text: 'সবার ভিত্তি', link: '/ai-engineering/roadmap-core' }
          ]
        },
        {
          text: 'অন্য AI বই',
          collapsed: true,
          items: [
            { text: 'AI Engineer', link: '/ai-engineer/' },
            { text: 'AI Agent Engineer', link: '/ai-agent-engineer/' },
            { text: 'Harness Engineer', link: '/harness-engineer/' },
            { text: 'Voice AI Engineer', link: '/voice-ai-engineer/' },
            { text: 'LLM Engineer', link: '/llm-engineer/' },
            { text: 'LLM Inference Engineer', link: '/llm-inference-engineer/' },
            { text: 'Gen AI Engineer', link: '/genai-engineer/' },
            { text: 'MLOps Engineer', link: '/mlops-engineer/' },
            { text: 'Forward Deployed Engineer', link: '/forward-deployed-engineer/' },
            { text: 'ML Engineer', link: '/ml-engineer/' },
            { text: 'Deep Learning Engineer', link: '/deep-learning-engineer/' }
          ]
        }
      ],
      '/llm-engineer/': [
        {
          text: 'LLM Engineer',
          collapsed: false,
          items: [
            { text: '📖 পুরো পথ', link: '/llm-engineer/' }
          ]
        },
        {
          text: 'আগে পড়ুন',
          collapsed: false,
          items: [
            { text: 'AI Roadmap', link: '/ai-engineering/' },
            { text: 'সবার ভিত্তি', link: '/ai-engineering/roadmap-core' }
          ]
        },
        {
          text: 'অন্য AI বই',
          collapsed: true,
          items: [
            { text: 'AI Engineer', link: '/ai-engineer/' },
            { text: 'AI Agent Engineer', link: '/ai-agent-engineer/' },
            { text: 'Harness Engineer', link: '/harness-engineer/' },
            { text: 'Voice AI Engineer', link: '/voice-ai-engineer/' },
            { text: 'AI Architect', link: '/ai-architect/' },
            { text: 'LLM Inference Engineer', link: '/llm-inference-engineer/' },
            { text: 'Gen AI Engineer', link: '/genai-engineer/' },
            { text: 'MLOps Engineer', link: '/mlops-engineer/' },
            { text: 'Forward Deployed Engineer', link: '/forward-deployed-engineer/' },
            { text: 'ML Engineer', link: '/ml-engineer/' },
            { text: 'Deep Learning Engineer', link: '/deep-learning-engineer/' }
          ]
        }
      ],
      '/llm-inference-engineer/': [
        {
          text: 'LLM Inference Engineer',
          collapsed: false,
          items: [
            { text: '📖 পুরো পথ', link: '/llm-inference-engineer/' }
          ]
        },
        {
          text: 'আগে পড়ুন',
          collapsed: false,
          items: [
            { text: 'AI Roadmap', link: '/ai-engineering/' },
            { text: 'সবার ভিত্তি', link: '/ai-engineering/roadmap-core' }
          ]
        },
        {
          text: 'অন্য AI বই',
          collapsed: true,
          items: [
            { text: 'AI Engineer', link: '/ai-engineer/' },
            { text: 'AI Agent Engineer', link: '/ai-agent-engineer/' },
            { text: 'Harness Engineer', link: '/harness-engineer/' },
            { text: 'Voice AI Engineer', link: '/voice-ai-engineer/' },
            { text: 'AI Architect', link: '/ai-architect/' },
            { text: 'LLM Engineer', link: '/llm-engineer/' },
            { text: 'Gen AI Engineer', link: '/genai-engineer/' },
            { text: 'MLOps Engineer', link: '/mlops-engineer/' },
            { text: 'Forward Deployed Engineer', link: '/forward-deployed-engineer/' },
            { text: 'ML Engineer', link: '/ml-engineer/' },
            { text: 'Deep Learning Engineer', link: '/deep-learning-engineer/' }
          ]
        }
      ],
      '/genai-engineer/': [
        {
          text: 'Gen AI Engineer',
          collapsed: false,
          items: [
            { text: '📖 পুরো পথ', link: '/genai-engineer/' }
          ]
        },
        {
          text: 'আগে পড়ুন',
          collapsed: false,
          items: [
            { text: 'AI Roadmap', link: '/ai-engineering/' },
            { text: 'সবার ভিত্তি', link: '/ai-engineering/roadmap-core' }
          ]
        },
        {
          text: 'অন্য AI বই',
          collapsed: true,
          items: [
            { text: 'AI Engineer', link: '/ai-engineer/' },
            { text: 'AI Agent Engineer', link: '/ai-agent-engineer/' },
            { text: 'Harness Engineer', link: '/harness-engineer/' },
            { text: 'Voice AI Engineer', link: '/voice-ai-engineer/' },
            { text: 'AI Architect', link: '/ai-architect/' },
            { text: 'LLM Engineer', link: '/llm-engineer/' },
            { text: 'LLM Inference Engineer', link: '/llm-inference-engineer/' },
            { text: 'MLOps Engineer', link: '/mlops-engineer/' },
            { text: 'Forward Deployed Engineer', link: '/forward-deployed-engineer/' },
            { text: 'ML Engineer', link: '/ml-engineer/' },
            { text: 'Deep Learning Engineer', link: '/deep-learning-engineer/' }
          ]
        }
      ],
      '/mlops-engineer/': [
        {
          text: 'MLOps Engineer',
          collapsed: false,
          items: [
            { text: '📖 পুরো পথ', link: '/mlops-engineer/' }
          ]
        },
        {
          text: 'আগে পড়ুন',
          collapsed: false,
          items: [
            { text: 'AI Roadmap', link: '/ai-engineering/' },
            { text: 'সবার ভিত্তি', link: '/ai-engineering/roadmap-core' }
          ]
        },
        {
          text: 'অন্য AI বই',
          collapsed: true,
          items: [
            { text: 'AI Engineer', link: '/ai-engineer/' },
            { text: 'AI Agent Engineer', link: '/ai-agent-engineer/' },
            { text: 'Harness Engineer', link: '/harness-engineer/' },
            { text: 'Voice AI Engineer', link: '/voice-ai-engineer/' },
            { text: 'AI Architect', link: '/ai-architect/' },
            { text: 'LLM Engineer', link: '/llm-engineer/' },
            { text: 'LLM Inference Engineer', link: '/llm-inference-engineer/' },
            { text: 'Gen AI Engineer', link: '/genai-engineer/' },
            { text: 'Forward Deployed Engineer', link: '/forward-deployed-engineer/' },
            { text: 'ML Engineer', link: '/ml-engineer/' },
            { text: 'Deep Learning Engineer', link: '/deep-learning-engineer/' }
          ]
        }
      ],
      '/forward-deployed-engineer/': [
        {
          text: 'Forward Deployed Engineer',
          collapsed: false,
          items: [
            { text: '📖 পুরো পথ', link: '/forward-deployed-engineer/' }
          ]
        },
        {
          text: 'আগে পড়ুন',
          collapsed: false,
          items: [
            { text: 'AI Roadmap', link: '/ai-engineering/' },
            { text: 'সবার ভিত্তি', link: '/ai-engineering/roadmap-core' }
          ]
        },
        {
          text: 'অন্য AI বই',
          collapsed: true,
          items: [
            { text: 'AI Engineer', link: '/ai-engineer/' },
            { text: 'AI Agent Engineer', link: '/ai-agent-engineer/' },
            { text: 'Harness Engineer', link: '/harness-engineer/' },
            { text: 'Voice AI Engineer', link: '/voice-ai-engineer/' },
            { text: 'AI Architect', link: '/ai-architect/' },
            { text: 'LLM Engineer', link: '/llm-engineer/' },
            { text: 'LLM Inference Engineer', link: '/llm-inference-engineer/' },
            { text: 'Gen AI Engineer', link: '/genai-engineer/' },
            { text: 'MLOps Engineer', link: '/mlops-engineer/' },
            { text: 'ML Engineer', link: '/ml-engineer/' },
            { text: 'Deep Learning Engineer', link: '/deep-learning-engineer/' }
          ]
        }
      ],
      '/ml-engineer/': [
        {
          text: 'ML Engineer',
          collapsed: false,
          items: [
            { text: '📖 পুরো পথ', link: '/ml-engineer/' }
          ]
        },
        {
          text: 'আগে পড়ুন',
          collapsed: false,
          items: [
            { text: 'AI Roadmap', link: '/ai-engineering/' },
            { text: 'সবার ভিত্তি', link: '/ai-engineering/roadmap-core' }
          ]
        },
        {
          text: 'অন্য AI বই',
          collapsed: true,
          items: [
            { text: 'AI Engineer', link: '/ai-engineer/' },
            { text: 'AI Agent Engineer', link: '/ai-agent-engineer/' },
            { text: 'Harness Engineer', link: '/harness-engineer/' },
            { text: 'Voice AI Engineer', link: '/voice-ai-engineer/' },
            { text: 'AI Architect', link: '/ai-architect/' },
            { text: 'LLM Engineer', link: '/llm-engineer/' },
            { text: 'LLM Inference Engineer', link: '/llm-inference-engineer/' },
            { text: 'Gen AI Engineer', link: '/genai-engineer/' },
            { text: 'MLOps Engineer', link: '/mlops-engineer/' },
            { text: 'Forward Deployed Engineer', link: '/forward-deployed-engineer/' },
            { text: 'Deep Learning Engineer', link: '/deep-learning-engineer/' }
          ]
        }
      ],
      '/deep-learning-engineer/': [
        {
          text: 'Deep Learning Engineer',
          collapsed: false,
          items: [
            { text: '📖 পুরো পথ', link: '/deep-learning-engineer/' }
          ]
        },
        {
          text: 'আগে পড়ুন',
          collapsed: false,
          items: [
            { text: 'AI Roadmap', link: '/ai-engineering/' },
            { text: 'সবার ভিত্তি', link: '/ai-engineering/roadmap-core' }
          ]
        },
        {
          text: 'অন্য AI বই',
          collapsed: true,
          items: [
            { text: 'AI Engineer', link: '/ai-engineer/' },
            { text: 'AI Agent Engineer', link: '/ai-agent-engineer/' },
            { text: 'Harness Engineer', link: '/harness-engineer/' },
            { text: 'Voice AI Engineer', link: '/voice-ai-engineer/' },
            { text: 'AI Architect', link: '/ai-architect/' },
            { text: 'LLM Engineer', link: '/llm-engineer/' },
            { text: 'LLM Inference Engineer', link: '/llm-inference-engineer/' },
            { text: 'Gen AI Engineer', link: '/genai-engineer/' },
            { text: 'MLOps Engineer', link: '/mlops-engineer/' },
            { text: 'Forward Deployed Engineer', link: '/forward-deployed-engineer/' },
            { text: 'ML Engineer', link: '/ml-engineer/' }
          ]
        }
      ],
      '/backend/': [
        {
          text: '1. Internet & Protocol Basics',
          collapsed: false,
          items: [
            { text: 'HTTP/HTTPS এর ইতিহাস', link: '/backend/http-https-history' },
            { text: 'HTTP Methods', link: '/backend/http-methods' },
            { text: 'Status Codes', link: '/backend/status-codes' },
            { text: 'Request Headers', link: '/backend/request-headers' },
            { text: 'Response Headers', link: '/backend/response-headers' },
          ]
        },
        {
          text: '2. API Development',
          collapsed: true,
          items: [
            { text: 'API Design & REST', link: '/backend/api-design' },
            { text: 'RESTful APIs', link: '/backend/restful-apis' },
            { text: 'GraphQL', link: '/backend/graphql' },
            { text: 'WebSockets', link: '/backend/websockets' },
            { text: 'Server-Side Rendering', link: '/backend/server-side-rendering' },
            { text: 'API Versioning', link: '/backend/api-versioning' },
            { text: 'API Gateway', link: '/backend/api-gateway' },
            { text: 'API Docs (Swagger/OpenAPI)', link: '/backend/api-docs-swagger' },
            { text: 'Postman / Insomnia', link: '/backend/postman-insomnia' },
          ]
        },
        {
          text: '3. Backend Core Concepts',
          collapsed: true,
          items: [
            { text: 'Middleware', link: '/backend/middleware' },
            { text: 'Error Handling', link: '/backend/error-handling' },
            { text: 'Logging', link: '/backend/logging' },
            { text: 'Input Validation', link: '/backend/input-validation' },
            { text: 'Output Sanitization', link: '/backend/output-sanitization' },
            { text: 'File Uploads', link: '/backend/file-uploads' },
            { text: 'Streaming Data', link: '/backend/streaming-data' },
            { text: 'Pagination', link: '/backend/pagination' },
            { text: 'Filtering & Sorting', link: '/backend/filtering-sorting' },
            { text: 'Background Jobs & Scheduling', link: '/backend/background-jobs' },
          ]
        },
        {
          text: '4. Authentication & Security',
          collapsed: true,
          items: [
            { text: 'Authentication', link: '/backend/authentication' },
            { text: 'Authorization & Access Control', link: '/backend/authorization' },
            { text: 'Security Best Practices', link: '/backend/security-best-practices' },
          ]
        },
        {
          text: '5. Databases',
          collapsed: true,
          items: [
            { text: 'Database Design & Concepts', link: '/backend/database-design' },
            { text: 'SQL Queries', link: '/backend/sql-queries' },
            { text: 'Indexing & Optimization', link: '#' },
          ]
        },
        {
          text: '6. Caching & Performance',
          collapsed: true,
          items: [
            { text: 'Caching Strategies', link: '#' },
            { text: 'Redis & Memcached', link: '#' },
            { text: 'Rate Limiting', link: '#' },
          ]
        },
        {
          text: '7. Architecture & Scalability',
          collapsed: true,
          items: [
            { text: 'Monolith vs Microservices', link: '#' },
            { text: 'Scaling & Load Balancing', link: '#' },
            { text: 'Messaging (Queues/PubSub)', link: '#' },
          ]
        },
        {
          text: '8. DevOps & Infrastructure',
          collapsed: true,
          items: [
            { text: 'Docker & Kubernetes', link: '#' },
            { text: 'CI/CD & Config', link: '#' },
          ]
        },
        {
          text: '9. System Internals',
          collapsed: true,
          items: [
            { text: 'Async/Await & Promises', link: '#' },
            { text: 'Memory & Performance', link: '#' },
          ]
        },
        {
          text: '10. Testing & Tools',
          collapsed: true,
          items: [
            { text: 'Testing & Monitoring', link: '#' },
            { text: 'Git & Code Review', link: '#' },
          ]
        }
      ],
      '/python/': [
        { text: '📖 বই পরিচিতি ও সূচিপত্র', link: '/python/' },
        {
          text: 'Part 1: Python Basics',
          collapsed: false,
          items: [
            { text: '১. Python পরিচয় ও Install', link: '/python/basics' },
            { text: '২. Variable ও Data Type', link: '/python/variables' },
            { text: '৩. Operator: হিসাব ও তুলনা', link: '/python/operators' },
            { text: '৪. String: লেখা নিয়ে কাজ', link: '/python/strings' },
            { text: '৫. Input ও Output', link: '/python/io' },
            { text: '৬. if-else ও match: শর্ত', link: '/python/control-flow' },
            { text: '৭. Loop: for ও while', link: '/python/loops' },
            { text: '🛠 Project ও Revision', link: '/python/part-1-review' },
          ]
        },
        {
          text: 'Part 2: Data ও Function',
          collapsed: true,
          items: [
            { text: '৮. List: ক্রমে সাজানো ডেটা', link: '/python/lists' },
            { text: '৯. Tuple: যা বদলায় না', link: '/python/tuples' },
            { text: '১০. Dictionary: নাম দিয়ে খোঁজা', link: '/python/dictionaries' },
            { text: '১১. Set: একই জিনিস একবার', link: '/python/sets' },
            { text: '১২. Comprehension: ছোট লুপ', link: '/python/comprehensions' },
            { text: '১৩. Function: কোড ভাগ করা', link: '/python/functions' },
            { text: '১৪. Lambda ও Closure', link: '/python/advanced-functions' },
            { text: '🛠 Project ও Revision', link: '/python/part-2-review' },
          ]
        },
        {
          text: 'Part 3: File, Error ও Module',
          collapsed: true,
          items: [
            { text: '১৫. Module ও Package', link: '/python/modules-packages' },
            { text: '১৬. venv ও pip: Library বসানো', link: '/python/venv' },
            { text: '১৭. File, JSON ও CSV', link: '/python/file-handling' },
            { text: '১৮. bytes ও Binary Data', link: '/python/binary-data' },
            { text: '১৯. Exception: ভুল সামলানো', link: '/python/exceptions' },
            { text: '২০. Debugging: ভুল খোঁজা', link: '/python/debugging' },
            { text: '২১. Date ও Time', link: '/python/datetime' },
            { text: '২২. Regex: লেখায় Pattern খোঁজা', link: '/python/regex' },
            { text: '🛠 Project ও Revision', link: '/python/part-3-review' },
          ]
        },
        {
          text: 'Part 4: OOP ও Class',
          collapsed: true,
          items: [
            { text: '২৩. Class ও Object', link: '/python/oop-basics' },
            { text: '২৪. Inheritance ও Composition', link: '/python/oop-intermediate' },
            { text: '২৫. Property ও Abstraction', link: '/python/oop-advanced' },
            { text: '২৬. Magic Method: +, len(), ==', link: '/python/magic-methods' },
            { text: '২৭. Design Pattern', link: '/python/design-patterns' },
            { text: '🛠 Project ও Revision', link: '/python/part-4-review' },
          ]
        },
        {
          text: 'Part 5: Pythonic কোড লেখা',
          collapsed: true,
          items: [
            { text: '২৮. Iterator ও Generator', link: '/python/iter-gen' },
            { text: '২৯. Decorator: Function সাজানো', link: '/python/adv-decorators' },
            { text: '৩০. Context Manager: with', link: '/python/context-managers' },
            { text: '৩১. collections: তৈরি টুলবক্স', link: '/python/collections' },
            { text: '৩২. heapq ও bisect: ক্রম রাখা', link: '/python/heapq-bisect' },
            { text: '৩৩. Functional Programming', link: '/python/functional' },
            { text: '৩৪. Type Hint: টাইপ লিখে রাখা', link: '/python/type-hints' },
            { text: '৩৫. Advanced Type Hint', link: '/python/advanced-type-hints' },
            { text: '🛠 Project ও Revision', link: '/python/part-5-review' },
          ]
        },
        {
          text: 'Part 6: Test ও Clean Code',
          collapsed: true,
          items: [
            { text: '৩৬. Testing: pytest', link: '/python/testing' },
            { text: '৩৭. Logging: কী ঘটছে লিখে রাখা', link: '/python/logging' },
            { text: '৩৮. Code Quality: Ruff ও mypy', link: '/python/code-quality' },
            { text: '৩৯. Package বানানো ও Publish', link: '/python/packaging' },
            { text: '৪০. Security: কোড নিরাপদ রাখা', link: '/python/security' },
            { text: '🛠 Project ও Revision', link: '/python/part-6-review' },
          ]
        },
        {
          text: 'Part 7: API ও Database',
          collapsed: true,
          items: [
            { text: '৪১. API ও requests', link: '/python/apis' },
            { text: '৪২. Web Scraping', link: '/python/scraping' },
            { text: '৪৩. Database: SQLite ও ORM', link: '/python/databases' },
            { text: '৪৪. NumPy ও Pandas', link: '/python/data-processing' },
            { text: '৪৫. Matplotlib: ডেটা থেকে Chart', link: '/python/matplotlib' },
            { text: '৪৬. Machine Learning: scikit-learn', link: '/python/machine-learning' },
            { text: '৪৭. Socket: Network-এর ভেতরে', link: '/python/networking' },
            { text: '৪৮. OS ও Command Line Tool', link: '/python/system' },
            { text: '৪৯. Standard Library: সাথে আসা টুল', link: '/python/standard-library' },
            { text: '৫০. Tkinter: নিজের Desktop App', link: '/python/tkinter' },
            { text: '🛠 Project ও Revision', link: '/python/part-7-review' },
          ]
        },
        {
          text: 'Part 8: Async ও Memory',
          collapsed: true,
          items: [
            { text: '৫১. Thread ও Process', link: '/python/concurrency' },
            { text: '৫২. Async: asyncio', link: '/python/async' },
            { text: '৫৩. Memory কীভাবে চলে', link: '/python/memory' },
            { text: '৫৪. Performance: মেপে দ্রুত করা', link: '/python/performance' },
            { text: '৫৫. Descriptor', link: '/python/descriptors' },
            { text: '৫৬. Metaclass', link: '/python/metaclasses' },
            { text: '৫৭. Python ভেতরে কীভাবে চলে', link: '/python/python-internals' },
            { text: '৫৮. Modern Python ও পরের পথ', link: '/python/adv-topics' },
            { text: '🛠 Project ও Revision', link: '/python/part-8-review' },
          ]
        },
      ],
      '/typescript/': [
        { text: '📖 বই পরিচিতি ও সূচিপত্র', link: '/typescript/' },
        {
          text: 'Part 1: TypeScript Basics',
          collapsed: false,
          items: [
            { text: '১. TypeScript কী, আর কেন', link: '/typescript/getting-started' },
            { text: '২. যে JavaScript আগে জানা চাই', link: '/typescript/beginner' },
            { text: '৩. Install, tsconfig ও প্রথম Project', link: '/typescript/setup' },
            { text: '৪. মূল Type: string, number, boolean', link: '/typescript/basic-types' },
            { text: '৫. Array ও Tuple', link: '/typescript/arrays-tuples' },
            { text: '৬. Object-এর গঠন: type ও interface', link: '/typescript/objects-and-interfaces' },
            { text: '৭. Function-এর Type', link: '/typescript/functions' },
            { text: '৮. লম্বা Error পড়ার কৌশল', link: '/typescript/reading-errors' },
            { text: '🛠 Project ও Revision', link: '/typescript/part-1-review' },
          ]
        },
        {
          text: 'Part 2: Type দিয়ে ভাবা',
          collapsed: true,
          items: [
            { text: '৯. Union ও Literal: "এটি অথবা ওটি"', link: '/typescript/unions' },
            { text: '১০. Narrowing: প্রশ্ন করে নিশ্চিত হওয়া', link: '/typescript/narrowing' },
            { text: '১১. Tag দেওয়া Union: অসম্ভব অবস্থা অসম্ভব', link: '/typescript/discriminated-unions' },
            { text: '১২. null ও undefined: শত কোটি টাকার ভুল', link: '/typescript/null-safety' },
            { text: '১৩. any, unknown ও never', link: '/typescript/any-unknown-never' },
            { text: '১৪. type, interface ও জোড়া লাগানো', link: '/typescript/type-vs-interface' },
            { text: '১৫. Enum, আর তার ভালো বিকল্প', link: '/typescript/enums' },
            { text: '১৬. as, satisfies ও !: কখন TypeScript-কে থামাবেন', link: '/typescript/assertions' },
            { text: '🛠 Project ও Revision', link: '/typescript/part-2-review' },
          ]
        },
        {
          text: 'Part 3: Function, Class ও Module',
          collapsed: true,
          items: [
            { text: '১৭. Function আরও গভীরে: overload, callback, this', link: '/typescript/functions-advanced' },
            { text: '১৮. Class: নকশা ও তালা', link: '/typescript/classes' },
            { text: '১৯. Class জোড়া: implements, extends, abstract', link: '/typescript/oop' },
            { text: '২০. Module: ফাইল ভাগ, import ও export', link: '/typescript/modules-and-namespaces' },
            { text: '২১. Promise ও async: অপেক্ষার type', link: '/typescript/async' },
            { text: '২২. ভুল সামলানো: throw, না ফেরত?', link: '/typescript/error-handling' },
            { text: '🛠 Project ও Revision', link: '/typescript/part-3-review' },
          ]
        },
        {
          text: 'Part 4: Generics',
          collapsed: true,
          items: [
            { text: '২৩. Generics: খালি ঘরওয়ালা নকশা', link: '/typescript/generics' },
            { text: '২৪. Generic-এ শর্ত: extends ও keyof', link: '/typescript/generic-constraints' },
            { text: '২৫. Map, Set, Iterator ও Generic Class', link: '/typescript/collections' },
            { text: '২৬. Utility Type: তৈরি হাতিয়ারের বাক্স', link: '/typescript/utility-types' },
            { text: '🛠 Project ও Revision', link: '/typescript/part-4-review' },
          ]
        },
        {
          text: 'Part 5: Type থেকে Type',
          collapsed: true,
          items: [
            { text: '২৭. keyof, typeof ও Indexed Access: তিন চাবি', link: '/typescript/keyof-typeof' },
            { text: '২৮. Mapped Type: ঘরে ঘরে বদল', link: '/typescript/mapped-types' },
            { text: '২৯. Conditional Type ও infer: type-এর if', link: '/typescript/conditional-types' },
            { text: '৩০. Template Literal Type: লেখারও ছাঁচ', link: '/typescript/template-literal-types' },
            { text: '৩১. পেশাদারদের ছাঁদ: Brand, Builder, Event', link: '/typescript/advanced-patterns' },
            { text: '৩২. কোনটি কোথায় বসে: Compatibility ও Variance', link: '/typescript/compatibility' },
            { text: '🛠 Project ও Revision', link: '/typescript/part-5-review' },
          ]
        },
        {
          text: 'Part 6: Tooling',
          collapsed: true,
          items: [
            { text: '৩৩. tsconfig: কোন Setting কী করে', link: '/typescript/tsconfig' },
            { text: '৩৪. JavaScript থেকে TypeScript: চলন্ত গাড়ির চাকা বদল', link: '/typescript/js-to-ts' },
            { text: '৩৫. .d.ts ফাইল: কোড ছাড়া শুধু পরিচয়', link: '/typescript/declaration-files' },
            { text: '৩৬. Test: কোড আর Type দুটিরই', link: '/typescript/testing' },
            { text: '৩৭. Lint, Format, Build ও CI', link: '/typescript/tooling' },
            { text: '৩৮. Decorator: মাথার ওপর @', link: '/typescript/decorators' },
            { text: '৩৯. বড় Project: Compiler-কে দ্রুত রাখা', link: '/typescript/performance' },
            { text: '🛠 Project ও Revision', link: '/typescript/part-6-review' },
          ]
        },
        {
          text: 'Part 7: বাস্তব দুনিয়ায়',
          collapsed: true,
          items: [
            { text: '৪০. চলার সময়ের পাহারা: Zod', link: '/typescript/runtime-validation' },
            { text: '৪১. Browser ও DOM: পর্দার জিনিসের type', link: '/typescript/dom' },
            { text: '৪২. React-এ TypeScript: Props, State ও Hook', link: '/typescript/react' },
            { text: '৪৩. Node ও Express: Server-এ TypeScript', link: '/typescript/node-backend' },
            { text: '৪৪. এক Type, দুই প্রান্ত: Frontend ও Backend', link: '/typescript/fullstack-types' },
            { text: '🛠 Project ও Revision', link: '/typescript/part-7-review' },
          ]
        },
        {
          text: 'Part 8: Project ও Interview',
          collapsed: true,
          items: [
            { text: '৪৫. Project ১: Terminal-এ কাজের তালিকা', link: '/typescript/project-todo' },
            { text: '৪৬. Project ২: দোকানের Order API', link: '/typescript/project-api' },
            { text: '৪৭. Project ৩: নিজের ছোট Type-নিরাপদ ORM', link: '/typescript/project-query-builder' },
            { text: '৪৮. Interview: যা সত্যিই জিজ্ঞেস করে', link: '/typescript/interview' },
          ]
        },
      ],
      '/networking/': [
        { text: '📖 বই পরিচিতি ও সূচিপত্র', link: '/networking/' },
        {
          text: 'Part 1: প্রথম network',
          collapsed: false,
          items: [
            { text: '১. Network কী: রান্নাঘরে অর্ডার পৌঁছায় না কেন', link: '/networking/basics' },
            { text: '২. একটি click-এর পুরো যাত্রা', link: '/networking/one-click' },
            { text: '৩. OSI model: ভুলটি কোন তলায়', link: '/networking/osi-model' },
            { text: '৪. TCP/IP: খামের ভেতর খাম', link: '/networking/tcp-ip-model' },
            { text: '৫. তার, fiber আর Wi-Fi: সংকেত যেভাবে যায়', link: '/networking/cables' },
            { text: '৬. MAC address ও ARP: এই ঘরে কে কোনজন', link: '/networking/mac-addressing' },
            { text: '৭. IPv4: ঠিকানা, আর তার দুই ভাগ', link: '/networking/ipv4' },
            { text: '৮. তদন্তের যন্ত্রপাতি: ping থেকে tcpdump', link: '/networking/commands' },
            { text: '🛠 Project ও Revision', link: '/networking/part1-review' },
          ]
        },
        {
          text: 'Part 2: ঠিকানার হিসাব',
          collapsed: false,
          items: [
            { text: '৯. Subnetting: এক পাড়াকে চার ঘরে ভাগ', link: '/networking/subnetting' },
            { text: '১০. VLSM: সমান ভাগ নয়, মাপমতো ভাগ', link: '/networking/advanced-subnetting' },
            { text: '১১. DHCP: ঠিকানা বিলির খাতা', link: '/networking/dhcp-basics' },
            { text: '১২. NAT: এক ঠিকানায় পুরো দোকান', link: '/networking/nat' },
            { text: '১৩. Port forwarding: বাইরে থেকে ভেতরে', link: '/networking/port-forwarding' },
            { text: '১৪. IPv6: ঠিকানার অভাব যেখানে নেই', link: '/networking/ipv6' },
            { text: '🛠 Project ও Revision', link: '/networking/part2-review' },
          ]
        },
        {
          text: 'Part 3: ভরসার আলাপ',
          collapsed: false,
          items: [
            { text: '১৫. Port: এক ঠিকানায় অনেক দরজা', link: '/networking/ports' },
            { text: '১৬. UDP: ছুড়ে দেওয়া চিঠি', link: '/networking/udp' },
            { text: '১৭. TCP handshake: আলাপের আগে সম্মতি', link: '/networking/tcp-handshake' },
            { text: '১৮. হারানো packet: TCP কীভাবে টের পায়', link: '/networking/tcp-loss' },
            { text: '১৯. TCP-র গতি: জানালা আর ভিড়', link: '/networking/tcp-speed' },
            { text: '২০. বিদায় বলা: TIME_WAIT আর ফুরানো port', link: '/networking/tcp-close' },
            { text: '২১. Socket code: TCP-তে বার্তার সীমা নেই', link: '/networking/sockets' },
            { text: '২২. QUIC: একটি হারালে সবাই থামবে না', link: '/networking/quic' },
            { text: '🛠 Project ও Revision', link: '/networking/part3-review' },
          ]
        },
        {
          text: 'Part 4: নাম ও web',
          collapsed: false,
          items: [
            { text: '২৩. DNS: নাম থেকে ঠিকানা, কে কাকে জিজ্ঞেস করে', link: '/networking/dns-basics' },
            { text: '২৪. DNS-এর স্মৃতি: TTL আর বাসা বদল', link: '/networking/dns-ttl' },
            { text: '২৫. HTTP: চিঠির ভেতরের ভাষা', link: '/networking/http-basics' },
            { text: '২৬. HTTP/2: এক লাইনে একশো চাওয়া', link: '/networking/http2' },
            { text: '২৭. TLS: খোলা রাস্তায় তালা দেওয়া কথা', link: '/networking/tls' },
            { text: '২৮. Certificate: পরিচয়পত্রে সই কার', link: '/networking/certificates' },
            { text: '২৯. Reverse proxy: সামনের মানুষটি', link: '/networking/reverse-proxy' },
            { text: '৩০. Load balancer: এক দরজা, অনেক রান্নাঘর', link: '/networking/load-balancer' },
            { text: '৩১. HTTP cache: কে কতক্ষণ মনে রাখবে', link: '/networking/http-cache' },
            { text: '৩২. CDN: ক্রেতার পাশের গুদাম', link: '/networking/cdn' },
            { text: '🛠 Project ও Revision', link: '/networking/part4-review' },
          ]
        },
        {
          text: 'Part 5: অফিসের ভেতর',
          collapsed: false,
          items: [
            { text: '৩৩. Switch: পাঁচ মিনিট পরে সবাই ধীর কেন', link: '/networking/switching' },
            { text: '৩৪. VLAN: এক switch, কয়েকটি ঘর', link: '/networking/vlans' },
            { text: '৩৫. ঘর থেকে ঘরে: inter-VLAN routing', link: '/networking/inter-vlan' },
            { text: '৩৬. STP: একটি বাড়তি তার, পুরো দোকান অচল', link: '/networking/stp' },
            { text: '৩৭. EtherChannel ও LACP: দুটি তার, একটি দড়ি', link: '/networking/etherchannel' },
            { text: '৩৮. Wi-Fi-র বাতাস: যন্ত্র বাড়ালাম, গতি কমল', link: '/networking/wifi-air' },
            { text: '৩৯. Wi-Fi-তে হাঁটা: সিঁড়িতে কল কেটে যায়', link: '/networking/wifi-roaming' },
            { text: '🛠 Project ও Revision', link: '/networking/part5-review' },
          ]
        },
        {
          text: 'Part 6: দূরের পথ',
          collapsed: false,
          items: [
            { text: '৪০. Routing: প্রতিটি মোড়ে শুধু পরের মোড়', link: '/networking/routing-basics' },
            { text: '৪১. দুটি লাইন, তবু অন্ধ', link: '/networking/two-lines' },
            { text: '৪২. VRRP: দুই রাউটার, এক ঠিকানা', link: '/networking/vrrp' },
            { text: '৪৩. RIP: রাউটারদের কানাকানি', link: '/networking/routing-distance-vector' },
            { text: '৪৪. OSPF: সবার হাতে একই মানচিত্র', link: '/networking/routing-link-state' },
            { text: '৪৫. BGP: internet-এর পথ কে চেনে', link: '/networking/bgp-basics' },
            { text: '৪৬. BGP hijack: যেদিন ঠিকানা চুরি হলো', link: '/networking/bgp-hijack' },
            { text: '৪৭. Internet-এর মানচিত্র: তার, বাজার আর যমজ গুদাম', link: '/networking/internet-map' },
            { text: '🛠 Project ও Revision', link: '/networking/part6-review' },
          ]
        },
        {
          text: 'Part 7: নিরাপত্তা',
          collapsed: false,
          items: [
            { text: '৪৮. ACL: তালিকা পড়া হয় উপর থেকে', link: '/networking/acls' },
            { text: '৪৯. Firewall: যে পাহারাদার মনে রাখেন', link: '/networking/firewall' },
            { text: '৫০. DMZ: দোকানের সামনের উঠান', link: '/networking/dmz' },
            { text: '৫১. ARP spoofing: মাঝখানের মানুষ', link: '/networking/arp-spoofing' },
            { text: '৫২. খোলা দরজায় টোকা: scan, password আর খাতা', link: '/networking/exposed-doors' },
            { text: '৫৩. DDoS: হাজার ভুয়া ক্রেতা', link: '/networking/ddos' },
            { text: '৫৪. VPN: দুই শহরের মাঝে সুড়ঙ্গ', link: '/networking/vpn' },
            { text: '৫৫. বাইরে থেকে অফিস: রিনার laptop-এর VPN', link: '/networking/vpn-remote' },
            { text: '৫৬. Zero trust: ভেতরে থাকাই পরিচয় নয়', link: '/networking/zero-trust' },
            { text: '🛠 Project ও Revision', link: '/networking/part7-review' },
          ]
        },
        {
          text: 'Part 8: Linux, cloud ও বড় system',
          collapsed: false,
          items: [
            { text: '৫৭. Namespace: এক যন্ত্রের ভেতরে অনেক ঘর', link: '/networking/namespaces' },
            { text: '৫৮. Docker-এর network: firewall বন্ধ, দরজা খোলা', link: '/networking/docker-network' },
            { text: '৫৯. VXLAN: দুই দালান, এক ঘর', link: '/networking/vxlan' },
            { text: '৬০. Kubernetes-এর network: ঠিকানা বদলায়, নাম থাকে', link: '/networking/kubernetes-network' },
            { text: '৬১. VPC: ভাড়া বাড়ির নকশা', link: '/networking/vpc' },
            { text: '৬২. QoS: সবাই একসাথে গেলে কে আগে', link: '/networking/qos' },
            { text: '৬৩. দ্রুত server, ধীর পাতা: গতির আসল হিসাব', link: '/networking/performance' },
            { text: '৬৪. Monitoring: গ্রাহকের আগে জানা', link: '/networking/monitoring' },
            { text: '৬৫. eBPF: kernel-এর ভেতরে ছোট পাহারাদার', link: '/networking/ebpf' },
            { text: '🛠 Project ও Revision', link: '/networking/part8-review' },
          ]
        },
        {
          text: 'Part 9: Project ও Interview',
          collapsed: false,
          items: [
            { text: '৬৬. নিজের রাউটার: আশি লাইনে', link: '/networking/own-router' },
            { text: '৬৭. দোকানের রাউটার: load-shedding-এর পরের সকাল', link: '/networking/shop-router' },
            { text: '৬৮. নিজের DNS server: দশ সেকেন্ডে একবার', link: '/networking/own-dns' },
            { text: '৬৯. কোম্পানির network: আগে কাগজে', link: '/networking/company-plan' },
            { text: '৭০. কোম্পানির network: এক রাতে বাসা বদল', link: '/networking/company-build' },
            { text: '৭১. দুই রাউটার, দুই লাইন, আর চট্টগ্রাম', link: '/networking/company-doors' },
            { text: '৭২. হস্তান্তর: যে নিয়মের কথা কেউ জানত না', link: '/networking/company-handover' },
            { text: '৭৩. Interview: এক প্রশ্ন, পাঁচ গভীরতা', link: '/networking/interview-questions' },
            { text: '৭৪. Interview-এর টেবিলে: অচেনা রোগ আর ফাঁকা কাগজ', link: '/networking/interview-table' },
            { text: '🛠 শেষ Revision', link: '/networking/part9-review' },
          ]
        },
      ],
      '/design-patterns/': [
        {
          text: 'Level 1: Foundation',
          items: [
            { text: 'Introduction', link: '/design-patterns/' },
            { text: 'OOP Fundamentals', link: '/design-patterns/oop-basics' },
            { text: 'SOLID Principles', link: '/design-patterns/solid' },
            { text: 'DRY, KISS, YAGNI', link: '/design-patterns/core-principles' },
          ]
        }
      ],
      '/solution-architecture/': [
        {
          text: 'Level 1: Foundation',
          items: [
            { text: 'Architecture Intro', link: '/solution-architecture/' },
            { text: 'SDLC & Agile', link: '/solution-architecture/sdlc' },
            { text: 'System Design Basics', link: '/solution-architecture/system-design' },
            { text: 'Cloud Intro', link: '/solution-architecture/cloud-intro' },
          ]
        }
      ],
      '/fastapi/': [
        {
          text: 'Level 1: Beginner',
          collapsed: false,
          items: [
            { text: 'Introduction', link: '/fastapi/' },
            { text: 'Routing & Endpoints', link: '/fastapi/routing' },
            { text: 'Pydantic Models', link: '/fastapi/pydantic' },
            { text: 'Response Handling', link: '/fastapi/response-handling' },
            { text: 'Request Data (Body/Query/Path)', link: '/fastapi/request-data' },
          ]
        },
        {
          text: 'Level 2: Intermediate',
          collapsed: true,
          items: [
            { text: 'Path Configuration', link: '/fastapi/path-configuration' },
            { text: 'Dependency Injection', link: '/fastapi/dependencies' },
            { text: 'Security & Auth', link: '/fastapi/security' },
            { text: 'Database (SQLAlchemy)', link: '/fastapi/database' },
            { text: 'Middlewares', link: '/fastapi/middleware' },
            { text: 'Error Handling', link: '/fastapi/error-handling' },
          ]
        },
        {
          text: 'Level 3: Advanced',
          collapsed: true,
          items: [
            { text: 'Advanced Pydantic', link: '/fastapi/pydantic-advanced' },
            { text: 'Testing (Pytest)', link: '/fastapi/testing' },
            { text: 'Performance & Scalability', link: '/fastapi/performance' },
            { text: 'WebSockets', link: '/fastapi/websockets' },
          ]
        },
        {
          text: 'Level 4: Expert',
          collapsed: true,
          items: [
            { text: 'App Architecture', link: '/fastapi/architecture' },
            { text: 'Deployment & DevOps', link: '/fastapi/deployment' },
            { text: 'API Best Practices', link: '/fastapi/best-practices' },
          ]
        },
        {
          text: 'Practical Projects',
          collapsed: false,
          items: [
            { text: 'Project 1: Task Manager API', link: '/fastapi/project-task-manager' },
            { text: 'Project 2: Contact App', link: '/fastapi/project-contact-app' },
            { text: 'Project 3: Blog Engine', link: '/fastapi/project-blog-engine' },
            { text: 'Project 4: Library System', link: '/fastapi/project-library-system' },
            { text: 'Project 5: Real-time Chat', link: '/fastapi/project-chat-app' },
          ]
        }
      ],
      '/django/': [
        {
          text: 'Level 1: Foundation',
          collapsed: false,
          items: [
            { text: 'Introduction', link: '/django/' },
            { text: 'Basics & Setup', link: '/django/basics' },
            { text: 'First Django Project', link: '/django/first-project' },
            { text: 'Django Apps', link: '/django/apps' },
            { text: 'URLs and Routing', link: '/django/routing' },
            { text: 'Views (FBV)', link: '/django/views' },
            { text: 'Templates Basics', link: '/django/templates' },
            { text: 'Models & ORM Basics', link: '/django/models-intro' },
            { text: 'Django Admin', link: '/django/admin' },
            { text: 'Forms Basics', link: '/django/forms' },
            { text: 'Static Files', link: '/django/static-files' },
          ]
        },
        {
          text: 'Level 2: Intermediate',
          collapsed: true,
          items: [
            { text: 'Models - Advanced Fields', link: '/django/models-advanced' },
            { text: 'Model Methods & Properties', link: '/django/model-methods' },
            { text: 'QuerySets & Database Queries', link: '/django/querysets' },
            { text: 'Advanced Queries & Optimization', link: '/django/advanced-queries' },
            { text: 'Model Relationships Deep Dive', link: '/django/model-relationships' },
            { text: 'Class Based Views (CBV)', link: '/django/views-cbv' },
            { text: 'Generic Views (CRUD)', link: '/django/views-generic' },
            { text: 'Forms Advanced & Formsets', link: '/django/forms-advanced' },
            { text: 'User Authentication & Login', link: '/django/authentication' },
            { text: 'User Registration & Custom Model', link: '/django/registration' },
            { text: 'Permissions & Authorization', link: '/django/permissions' },
            { text: 'Sessions Framework', link: '/django/sessions' },
            { text: 'Messages Framework', link: '/django/messages' },
            { text: 'Middleware', link: '/django/middleware' },
            { text: 'Django Signals', link: '/django/signals' },
            { text: 'Templates Advanced', link: '/django/templates-advanced' },
            { text: 'Email Sending', link: '/django/email-sending' },
            { text: 'Media Files', link: '/django/media-files' },
            { text: 'Pagination', link: '/django/pagination' },
          ]
        },
        {
          text: 'Level 3: Advanced',
          collapsed: true,
          items: [
            { text: 'Custom User Model', link: '/django/custom-user-model' },
            { text: 'Introduction to DRF', link: '/django/drf-intro' },
            { text: 'DRF Serializers', link: '/django/drf-serializers' },
            { text: 'DRF Views & ViewSets', link: '/django/drf-views' },
            { text: 'DRF Authentication', link: '/django/drf-authentication' },
            { text: 'DRF Permissions', link: '/django/drf-permissions' },
            { text: 'DRF Advanced Topics', link: '/django/drf-advanced' },
            { text: 'Advanced File Uploads', link: '/django/file-uploads-advanced' },
            { text: 'Caching', link: '/django/caching' },
            { text: 'Database Optimization', link: '/django/database-optimization' },
            { text: 'Testing', link: '/django/testing' },
            { text: 'Advanced Testing', link: '/django/advanced-testing' },
            { text: 'Custom Management Commands', link: '/django/custom-commands' },
            { text: 'Celery Integration', link: '/django/celery-integration' },
            { text: 'WebSockets & Channels', link: '/django/websockets-channels' },
            { text: 'Full-Text Search', link: '/django/full-text-search' },
            { text: 'API Documentation', link: '/django/api-documentation' },
            { text: 'Background Jobs (RQ)', link: '/django/background-jobs' },
            { text: 'Multi-tenancy', link: '/django/multi-tenancy' },
            { text: 'Internationalization (i18n)', link: '/django/internationalization' },
            { text: 'Localization (l10n)', link: '/django/localization' },
          ]
        },
        {
          text: 'Level 4: Expert',
          collapsed: true,
          items: [
            { text: 'Security Best Practices', link: '/django/security-best-practices' },
            { text: 'Django Security Features', link: '/django/security-features' },
            { text: 'Database Transactions', link: '/django/database-transactions' },
            { text: 'Database Migrations Advanced', link: '/django/migrations-advanced' },
            { text: 'Custom Model Fields', link: '/django/custom-model-fields' },
            { text: 'Django Admin Customization', link: '/django/admin-customization' },
            { text: 'Performance Optimization', link: '/django/performance-optimization' },
            { text: 'Deployment Preparation', link: '/django/deployment-preparation' },
            { text: 'Deployment - Traditional', link: '/django/deployment-traditional' },
            { text: 'Deployment - Docker', link: '/django/deployment-docker' },
            { text: 'Deployment - Cloud Platforms', link: '/django/deployment-cloud' },
            { text: 'Scalability', link: '/django/scalability' },
            { text: 'GraphQL with Django', link: '/django/graphql' },
            { text: 'Django and Microservices', link: '/django/microservices' },
            { text: 'Logging and Monitoring', link: '/django/logging-monitoring' },
            { text: 'Content Management', link: '/django/content-management' },
            { text: 'E-commerce with Django', link: '/django/ecommerce' },
            { text: 'Django Packages Ecosystem', link: '/django/packages-ecosystem' },
            { text: 'Custom Middlewares Advanced', link: '/django/middleware-advanced' },
            { text: 'Database Routers', link: '/django/database-routers' },
            { text: 'Django Channels Advanced', link: '/django/channels-advanced' },
            { text: 'DRF Advanced', link: '/django/drf-advanced' },
            { text: 'Custom Template Backends', link: '/django/template-backends' },
            { text: 'Django Optimization Techniques', link: '/django/optimization-techniques' },
          ]
        }
      ],
      '/django-rest-framework/': [
        {
          text: 'Level 1: Foundation',
          collapsed: false,
          items: [
            { text: 'Introduction', link: '/django-rest-framework/' },
          ]
        },
        {
          text: 'Level 2: Intermediate',
          collapsed: true,
          items: []
        },
        {
          text: 'Level 3: Advanced',
          collapsed: true,
          items: []
        },
        {
          text: 'Level 4: Expert',
          collapsed: true,
          items: []
        }
      ],
      '/docker/': [
        { text: '📖 বই পরিচিতি ও সূচিপত্র', link: '/docker/' },
        {
          text: 'Part 1: Docker Basics',
          collapsed: false,
          items: [
            { text: '১. Docker কী, আর কেন', link: '/docker/intro' },
            { text: '২. Docker বসানো: Windows, macOS, Linux', link: '/docker/installation' },
            { text: '৩. প্রথম Container: docker run', link: '/docker/containers' },
            { text: '৪. Container-এর জীবনচক্র', link: '/docker/lifecycle' },
            { text: '৫. ভেতরে উঁকি: exec, logs, cp, inspect', link: '/docker/interaction' },
            { text: '৬. Port: বাইরে থেকে দরজা খোলা', link: '/docker/ports' },
            { text: '৭. Environment Variable: একই image, আলাদা setting', link: '/docker/env-vars' },
            { text: '৮. Image-এর ভেতরে: Layer, Tag ও পরিষ্কার', link: '/docker/images' },
            { text: '৯. Docker Hub: খোঁজা, বাছাই, পাঠানো', link: '/docker/hub' },
            { text: '🛠 Project ও Revision', link: '/docker/part-1-review' },
          ]
        },
        {
          text: 'Part 2: Dockerfile ও Image',
          collapsed: true,
          items: [
            { text: '১০. Dockerfile: নিজের Image বানানো', link: '/docker/dockerfile-basics' },
            { text: '১১. Dockerfile-এর সব নির্দেশ', link: '/docker/dockerfile-instructions' },
            { text: '১২. .dockerignore: কী পাঠাব না', link: '/docker/dockerignore' },
            { text: '১৩. Build দ্রুত করা: Cache ও BuildKit', link: '/docker/cache-optimization' },
            { text: '১৪. Multi-stage Build: রান্নাঘর আলাদা, পরিবেশন আলাদা', link: '/docker/multi-stage-builds' },
            { text: '১৫. ছোট Image: Slim, Alpine, Distroless', link: '/docker/image-optimization' },
            { text: '১৬. ভালো Dockerfile: তৈরি ছক ও Checklist', link: '/docker/dockerfile-best-practices' },
            { text: '🛠 Project ও Revision', link: '/docker/part-2-review' },
          ]
        },
        {
          text: 'Part 3: Data ও Network',
          collapsed: true,
          items: [
            { text: '১৭. Volume: ডেটা যেন না হারায়', link: '/docker/volumes' },
            { text: '১৮. Bind Mount: কোড বদলালেই দেখা যাক', link: '/docker/bind-mounts' },
            { text: '১৯. Network: Container-রা কথা বলুক', link: '/docker/networking' },
            { text: '২০. Network-এর ভেতরের কথা', link: '/docker/advanced-networking' },
            { text: '🛠 Project ও Revision', link: '/docker/part-3-review' },
          ]
        },
        {
          text: 'Part 4: Docker Compose',
          collapsed: true,
          items: [
            { text: '২১. Docker Compose: এক ফাইলে পুরো app', link: '/docker/docker-compose-intro' },
            { text: '২২. Compose ফাইলের সব অংশ', link: '/docker/docker-compose-services' },
            { text: '২৩. Compose-এ Network ও Volume', link: '/docker/docker-compose-networks-volumes' },
            { text: '২৪. Health Check: চলছে, নাকি সত্যিই ভালো আছে', link: '/docker/healthchecks' },
            { text: '২৫. Compose-এর উন্নত কৌশল', link: '/docker/docker-compose-advanced' },
            { text: '🛠 Project ও Revision', link: '/docker/part-4-review' },
          ]
        },
        {
          text: 'Part 5: Registry ও CI/CD',
          collapsed: true,
          items: [
            { text: '২৬. Tag-এর কৌশল: কোন version কোথায় চলছে', link: '/docker/tagging-strategy' },
            { text: '২৭. নিজের Registry: GHCR, Harbor, নিজের server', link: '/docker/registry' },
            { text: '২৮. Multi-arch: Intel ও ARM দুটিতেই চলা', link: '/docker/multi-arch' },
            { text: '২৯. CI/CD: Push দিলেই Image, তারপর Deploy', link: '/docker/cicd' },
            { text: '🛠 Project ও Revision', link: '/docker/part-5-review' },
          ]
        },
        {
          text: 'Part 6: Security',
          collapsed: true,
          items: [
            { text: '৩০. Container Security: ঘর তালা দেওয়া', link: '/docker/security-basics' },
            { text: '৩১. Secrets: গোপন কথা গোপন রাখা', link: '/docker/secrets' },
            { text: '৩২. Scan, SBOM ও সই: ভেতরে কী আছে জানা', link: '/docker/security-scanning' },
            { text: '৩৩. Rootless Docker: root ছাড়া পুরো ব্যবস্থা', link: '/docker/rootless' },
            { text: '🛠 Project ও Revision', link: '/docker/part-6-review' },
          ]
        },
        {
          text: 'Part 7: Production',
          collapsed: true,
          items: [
            { text: '৩৪. CPU ও Memory-র সীমা', link: '/docker/resource-management' },
            { text: '৩৫. Logs: জমা, ঘোরানো, এক জায়গায় আনা', link: '/docker/container-logs' },
            { text: '৩৬. Monitoring: সমস্যা আগে জানা', link: '/docker/monitoring' },
            { text: '৩৭. Production: একটি Server-এ ঠিকঠাক চালানো', link: '/docker/production' },
            { text: '৩৮. দূরের Docker, আর API', link: '/docker/context' },
            { text: '৩৯. সমস্যা খোঁজা: ধাপে ধাপে', link: '/docker/troubleshooting' },
            { text: '🛠 Project ও Revision', link: '/docker/part-7-review' },
          ]
        },
        {
          text: 'Part 8: ভেতরের কথা ও Orchestration',
          collapsed: true,
          items: [
            { text: '৪০. Docker-এর ভেতরের কথা', link: '/docker/architecture' },
            { text: '৪১. Podman, containerd ও অন্যরা', link: '/docker/alternatives' },
            { text: '৪২. Orchestration ও Swarm: এক থেকে অনেক', link: '/docker/swarm-basics' },
            { text: '৪৩. Stack: Update, Rollback, Secret ও Config', link: '/docker/swarm-stack' },
            { text: '৪৪. Kubernetes: কখন, আর প্রথম পা', link: '/docker/docker-vs-k8s' },
            { text: '🛠 Project ও Revision', link: '/docker/part-8-review' },
          ]
        },
        {
          text: 'Part 9: Project ও Interview',
          collapsed: true,
          items: [
            { text: 'Real-World Project: Static Website with Nginx', link: '/docker/project-static-website' },
            { text: '৪৬. Project: API, Database ও Cache', link: '/docker/project-flask-app' },
            { text: '৪৭. Project: ছোট ছোট Service, একটি দরজা', link: '/docker/project-microservices' },
            { text: '৪৮. Project: WordPress, MERN ও ELK', link: '/docker/project-ready-stacks' },
            { text: '৪৯. Interview প্রস্তুতি ও Cheat Sheet', link: '/docker/interview' },
          ]
        },
      ],
      '/nodejs/': [
        { text: '📖 বই পরিচিতি ও সূচিপত্র', link: '/nodejs/' },
        {
          text: 'Part 1: Node.js Basics',
          collapsed: false,
          items: [
            { text: '১. Node.js কী, আর বসানো', link: '/nodejs/prerequisites' },
            { text: '২. যে JavaScript লাগবেই', link: '/nodejs/js-fundamentals' },
            { text: '৩. আধুনিক JavaScript: যা সব কোডে দেখবেন', link: '/nodejs/es6-advanced' },
            { text: '৪. Module: কোড ভাগ করা, ESM ও CommonJS', link: '/nodejs/modules' },
            { text: '৫. npm: অন্যের কোড নেওয়া, সাবধানে', link: '/nodejs/npm' },
            { text: '৬. Process: Argument, Setting ও বিদায়', link: '/nodejs/process-env' },
            { text: '৭. Node ভেতরে কীভাবে চলে', link: '/nodejs/core-concepts' },
            { text: '🛠 Project ও Revision', link: '/nodejs/part-1-review' },
          ]
        },
        {
          text: 'Part 2: ভেতরের হাতিয়ার',
          collapsed: true,
          items: [
            { text: '৮. ফাইল ও Folder', link: '/nodejs/file-system' },
            { text: '৯. path, url, crypto, os: ছোট যন্ত্রের বাক্স', link: '/nodejs/built-in-modules' },
            { text: '১০. EventEmitter: খবর দেওয়া, খবর শোনা', link: '/nodejs/events' },
            { text: '১১. Buffer: কাঁচা byte নিয়ে কাজ', link: '/nodejs/buffers' },
            { text: '১২. Stream: বালতি নয়, পাইপ', link: '/nodejs/streams-buffers' },
            { text: '১৩. HTTP: Framework ছাড়া একটি server', link: '/nodejs/http-server' },
            { text: '১৪. fetch: অন্য server-এর সাথে কথা', link: '/nodejs/fetch' },
            { text: '🛠 Project ও Revision', link: '/nodejs/part-2-review' },
          ]
        },
        {
          text: 'Part 3: Async গভীরে',
          collapsed: true,
          items: [
            { text: '১৫. Callback থেকে async/await', link: '/nodejs/async-programming' },
            { text: '১৬. Event Loop: রিনার চক্কর, ধাপে ধাপে', link: '/nodejs/event-loop' },
            { text: '১৭. একসাথে কতজন: সীমা, বাতিল, তালা', link: '/nodejs/concurrency' },
            { text: '১৮. ভুল সামলানো: ধরা, বলা, মরা', link: '/nodejs/error-handling' },
            { text: '১৯. Debugging: গোয়েন্দার যন্ত্রপাতি', link: '/nodejs/debugging' },
            { text: '🛠 Project ও Revision', link: '/nodejs/part-3-review' },
          ]
        },
        {
          text: 'Part 4: Express ও REST API',
          collapsed: true,
          items: [
            { text: '২০. Express: প্রথম আসল API', link: '/nodejs/express' },
            { text: '২১. Middleware ও Error Handler', link: '/nodejs/advanced-express' },
            { text: '২২. REST: এমন ঠিকানা যা আন্দাজ করা যায়', link: '/nodejs/rest-api' },
            { text: '২৩. Validation: দরজায় পাহারাদার', link: '/nodejs/validation' },
            { text: '২৪. Pagination, Filter ও Sort', link: '/nodejs/pagination' },
            { text: '২৫. File Upload: ছবি নেওয়া, নিরাপদে', link: '/nodejs/file-handling' },
            { text: '২৬. API Documentation: OpenAPI', link: '/nodejs/api-docs' },
            { text: '২৭. Fastify, Hono, নাকি Express?', link: '/nodejs/fastify' },
            { text: '🛠 Project ও Revision', link: '/nodejs/part-4-review' },
          ]
        },
        {
          text: 'Part 5: Database',
          collapsed: true,
          items: [
            { text: '২৮. Database ও SQL: Restart-এর পরেও মনে রাখা', link: '/nodejs/database' },
            { text: '২৯. PostgreSQL ও Connection Pool', link: '/nodejs/postgres' },
            { text: '৩০. Transaction ও Migration: সব, নয়তো কিছুই না', link: '/nodejs/transactions' },
            { text: '৩১. ORM: Drizzle ও Prisma', link: '/nodejs/prisma' },
            { text: '৩২. MongoDB ও Mongoose: Document Database', link: '/nodejs/mongodb' },
            { text: '৩৩. Cache ও Redis: উত্তর হাতের কাছে', link: '/nodejs/caching' },
            { text: '🛠 Project ও Revision', link: '/nodejs/part-5-review' },
          ]
        },
        {
          text: 'Part 6: Login ও Security',
          collapsed: true,
          items: [
            { text: '৩৪. Login: Password ও Session', link: '/nodejs/auth' },
            { text: '৩৫. JWT: স্বাক্ষর করা Token', link: '/nodejs/jwt' },
            { text: '৩৬. Authorization: কে কী পারবে', link: '/nodejs/authorization' },
            { text: '৩৭. OAuth ও "Google দিয়ে Login"', link: '/nodejs/oauth' },
            { text: '৩৮. Web Security: API-র পাহারা', link: '/nodejs/security' },
            { text: '৩৯. Security: Package, গোপন তথ্য ও Webhook', link: '/nodejs/advanced-security' },
            { text: '🛠 Project ও Revision', link: '/nodejs/part-6-review' },
          ]
        },
        {
          text: 'Part 7: Test ও কাঠামো',
          collapsed: true,
          items: [
            { text: '৪০. Test লেখা: node:test দিয়ে', link: '/nodejs/testing-quality' },
            { text: '৪১. API Test: আসল Request দিয়ে', link: '/nodejs/api-testing' },
            { text: '৪২. Node.js-এ TypeScript', link: '/nodejs/typescript' },
            { text: '৪৩. বড় হলে সাজানো: Layer, Module, Dependency', link: '/nodejs/code-structure' },
            { text: '🛠 Project ও Revision', link: '/nodejs/part-7-review' },
          ]
        },
        {
          text: 'Part 8: Real-time ও Service',
          collapsed: true,
          items: [
            { text: '৪৪. Real-time: SSE ও WebSocket', link: '/nodejs/realtime-communication' },
            { text: '৪৫. Socket.IO: ঘর, উত্তর ও আবার জোড়া', link: '/nodejs/socketio' },
            { text: '৪৬. Background Job: BullMQ', link: '/nodejs/jobs-queues' },
            { text: '৪৭. Message Queue: RabbitMQ, Kafka ও Outbox', link: '/nodejs/message-queues' },
            { text: '৪৮. GraphQL: যতটুকু চাই, ততটুকু', link: '/nodejs/graphql' },
            { text: '৪৯. gRPC ও tRPC: দূরের Function ডাকা', link: '/nodejs/grpc-trpc' },
            { text: '৫০. NestJS: সাজানো বড় বাড়ি', link: '/nodejs/nestjs' },
            { text: '৫১. Microservice: ভাগ করব, নাকি করব না?', link: '/nodejs/microservices' },
            { text: '🛠 Project ও Revision', link: '/nodejs/part-8-review' },
          ]
        },
        {
          text: 'Part 9: Production',
          collapsed: true,
          items: [
            { text: '৫২. Log, Metrics ও Trace: চলন্ত App-এর চোখ', link: '/nodejs/logging-monitoring' },
            { text: '৫৩. Performance: আগে মাপুন', link: '/nodejs/performance' },
            { text: '৫৪. Worker Thread ও Cluster: সব Core কাজে লাগানো', link: '/nodejs/workers-cluster' },
            { text: '৫৫. Reliability: ভাঙবেই, তবু চলবে', link: '/nodejs/reliability' },
            { text: '৫৬. Node App-এর Docker Image', link: '/nodejs/docker' },
            { text: '৫৭. CI/CD: Push থেকে Production', link: '/nodejs/cicd' },
            { text: '৫৮. কোথায় চালাবেন: VPS, Platform, Serverless', link: '/nodejs/cloud' },
            { text: '৫৯. System Design: একটি থেকে লাখো', link: '/nodejs/system-design' },
            { text: '🛠 Project ও Revision', link: '/nodejs/part-9-review' },
          ]
        },
        {
          text: 'Part 10: Project ও Interview',
          collapsed: true,
          items: [
            { text: '৬০. Project ১: Link ছোট করার সেবা', link: '/nodejs/project-url-shortener' },
            { text: '৬১. Project ২: Blog API, TypeScript-এ', link: '/nodejs/project-blog-api' },
            { text: '৬২. Project ৩: Chat, যেখানে Message হারায় না', link: '/nodejs/project-chat' },
            { text: '৬৩. Project ৪: দোকান, টাকা ও Stock-সহ', link: '/nodejs/project-shop' },
            { text: '৬৪. Interview: যা সত্যিই জিজ্ঞেস করে', link: '/nodejs/interview' },
          ]
        },
      ],
      '/database/': [
        { text: '📖 বই পরিচিতি ও সূচিপত্র', link: '/database/' },
        {
          text: 'Part 1: প্রথম টেবিল',
          collapsed: false,
          items: [
            { text: '১. Database কী, আর কেন খাতা নয়', link: '/database/why-database' },
            { text: '২. PostgreSQL বসানো ও প্রথম টেবিল', link: '/database/first-table' },
            { text: '৩. SELECT: দরকারি সারি ও ঘর', link: '/database/select' },
            { text: '৪. সাজানো, LIMIT ও DISTINCT', link: '/database/sort-limit' },
            { text: '৫. INSERT, UPDATE, DELETE', link: '/database/changing-data' },
            { text: '৬. NULL: জানি না', link: '/database/nulls' },
            { text: '৭. Data type: টাকা, তারিখ, লেখা', link: '/database/types' },
            { text: '🛠 Project ও Revision', link: '/database/part1-review' },
          ]
        },
        {
          text: 'Part 2: প্রশ্ন করা',
          collapsed: true,
          items: [
            { text: '৮. গোনা ও যোগ: GROUP BY', link: '/database/group-by' },
            { text: '৯. JOIN: টেবিল জোড়া', link: '/database/joins' },
            { text: '১০. LEFT JOIN: যারা নেই তারাও', link: '/database/outer-joins' },
            { text: '১১. প্রশ্নের ভেতরে প্রশ্ন', link: '/database/subqueries' },
            { text: '১২. WITH: ধাপে ধাপে, আর recursion', link: '/database/cte' },
            { text: '১৩. Window function: সারি না হারিয়ে হিসাব', link: '/database/windows' },
            { text: '১৪. লেখা, তারিখ ও CASE', link: '/database/text-dates' },
            { text: '১৫. থাকলে বদলাও: UPSERT ও MERGE', link: '/database/upsert' },
            { text: '🛠 Project ও Revision', link: '/database/part2-review' },
          ]
        },
        {
          text: 'Part 3: নকশা',
          collapsed: true,
          items: [
            { text: '১৬. Primary key: সংখ্যা, না UUID?', link: '/database/keys' },
            { text: '১৭. সম্পর্ক ও foreign key', link: '/database/relations' },
            { text: '১৮. Constraint: ভুল ঢুকতেই না দেওয়া', link: '/database/constraints' },
            { text: '১৯. Normalization: এক তথ্য এক জায়গায়', link: '/database/normalization' },
            { text: '২০. ইচ্ছা করে copy রাখা', link: '/database/denormalization' },
            { text: '২১. View ও materialized view', link: '/database/views' },
            { text: '২২. JSONB: টেবিলের ভেতরে নমনীয় ঘর', link: '/database/jsonb' },
            { text: '২৩. চলন্ত app-এ schema বদলানো', link: '/database/migrations' },
            { text: '🛠 Project ও Revision', link: '/database/part3-review' },
          ]
        },
        {
          text: 'Part 4: গতি',
          collapsed: true,
          items: [
            { text: '২৪. ভেতরে কী আছে: page ও cache', link: '/database/storage' },
            { text: '২৫. Index: B-tree', link: '/database/btree' },
            { text: '২৬. EXPLAIN পড়া', link: '/database/explain' },
            { text: '২৭. কয়েক ঘরের index, আর ছোট index', link: '/database/index-design' },
            { text: '২৮. GIN, GiST, BRIN, Hash', link: '/database/other-indexes' },
            { text: '২৯. Planner কীভাবে আন্দাজ করে', link: '/database/planner' },
            { text: '৩০. Join চালানোর তিন উপায়', link: '/database/join-algorithms' },
            { text: '৩১. ধীর query খোঁজা ও সারানো', link: '/database/slow-queries' },
            { text: '🛠 Project ও Revision', link: '/database/part4-review' },
          ]
        },
        {
          text: 'Part 5: একসাথে অনেকে',
          collapsed: true,
          items: [
            { text: '৩২. Transaction: সব, নয়তো কিছুই না', link: '/database/transactions' },
            { text: '৩৩. MVCC: এক সারির অনেক রূপ', link: '/database/mvcc' },
            { text: '৩৪. Isolation: কে কী দেখে', link: '/database/isolation' },
            { text: '৩৫. Lock: আগে আমি', link: '/database/locks' },
            { text: '৩৬. Deadlock ও lock-এর লাইন', link: '/database/deadlocks' },
            { text: '৩৭. VACUUM: ফেলে যাওয়া সারি', link: '/database/vacuum' },
            { text: '৩৮. WAL: বিদ্যুৎ গেলেও', link: '/database/wal' },
            { text: '🛠 Project ও Revision', link: '/database/part5-review' },
          ]
        },
        {
          text: 'Part 6: App ও Database',
          collapsed: true,
          items: [
            { text: '৩৯. Python থেকে, আর SQL injection', link: '/database/from-app' },
            { text: '৪০. Connection pool', link: '/database/pooling' },
            { text: '৪১. ORM ও N+1 সমস্যা', link: '/database/orm' },
            { text: '৪২. Function ও trigger', link: '/database/functions' },
            { text: '৪৩. Role, GRANT ও row level security', link: '/database/security' },
            { text: '৪৪. লেখার ভেতরে খোঁজা', link: '/database/search' },
            { text: '৪৫. অর্থ ধরে খোঁজা: pgvector', link: '/database/vectors' },
            { text: '🛠 Project ও Revision', link: '/database/part6-review' },
          ]
        },
        {
          text: 'Part 7: Production',
          collapsed: true,
          items: [
            { text: '৪৬. Backup, আর সময়ে ফেরা', link: '/database/backup' },
            { text: '৪৭. Replication: একই খাতার কপি', link: '/database/replication' },
            { text: '৪৮. Failover: একজন পড়ে গেলে', link: '/database/failover' },
            { text: '৪৯. Partitioning: এক টেবিল, অনেক ড্রয়ার', link: '/database/partitioning' },
            { text: '৫০. Sharding: অনেক server-এ ভাগ', link: '/database/sharding' },
            { text: '৫১. Monitoring: database-এর নাড়ি', link: '/database/monitoring' },
            { text: '৫২. Tuning: কোন চাবি ঘোরাবেন', link: '/database/tuning' },
            { text: '৫৩. Version বদল ও logical replication', link: '/database/upgrades' },
            { text: '🛠 Project ও Revision', link: '/database/part7-review' },
          ]
        },
        {
          text: 'Part 8: SQL-এর বাইরে',
          collapsed: true,
          items: [
            { text: '৫৪. Redis: স্মৃতিতে রাখা', link: '/database/redis' },
            { text: '৫৫. MongoDB: document ধরে রাখা', link: '/database/mongodb' },
            { text: '৫৬. Wide column: Cassandra আর DynamoDB', link: '/database/wide-column' },
            { text: '৫৭. Analytics: column ধরে রাখা', link: '/database/analytics' },
            { text: '৫৮. MySQL আর SQLite: পরিচিত প্রতিবেশী', link: '/database/mysql-sqlite' },
            { text: '৫৯. কোন database কখন', link: '/database/choosing' },
            { text: '🛠 Project ও Revision', link: '/database/part8-review' },
          ]
        },
        {
          text: 'Part 9: নিজে বানানো ও Interview',
          collapsed: true,
          items: [
            { text: '৬০. নিজে বানাই: log আর hash index', link: '/database/build-log' },
            { text: '৬১. নিজে বানাই: LSM tree', link: '/database/build-lsm' },
            { text: '৬২. Project: রিনার দোকানের পুরো database', link: '/database/project-shop' },
            { text: '৬৩. Project: টাকার খাতা', link: '/database/project-ledger' },
            { text: '৬৪. SQL interview: ১২টি সমস্যা', link: '/database/sql-interview' },
            { text: '৬৫. Interview: প্রশ্ন ও উত্তর', link: '/database/interview' },
          ]
        },
      ],
      '/system-design/': [
        { text: '📖 বই পরিচিতি ও সূচিপত্র', link: '/system-design/' },
        {
          text: 'Part 1: System Design Basics',
          collapsed: false,
          items: [
            { text: '১. System Design কী, আর কীভাবে ভাবতে হয়', link: '/system-design/intro' },
            { text: '২. একটি Request-এর যাত্রা', link: '/system-design/request-journey' },
            { text: '৩. Requirement: কী বানাব, কী বানাব না', link: '/system-design/requirements' },
            { text: '৪. খামের পেছনে হিসাব', link: '/system-design/estimation' },
            { text: '৫. Latency, Throughput ও Percentile', link: '/system-design/latency-throughput' },
            { text: '৬. Scaling: একটি থেকে হাজার', link: '/system-design/scaling' },
            { text: '৭. Availability: বন্ধ না হওয়ার হিসাব', link: '/system-design/availability' },
            { text: '🛠 Project ও Revision', link: '/system-design/part-1-review' },
          ]
        },
        {
          text: 'Part 2: Network ও API',
          collapsed: true,
          items: [
            { text: '৮. TCP আর UDP: রেজিস্ট্রি চিঠি, না মাইকিং', link: '/system-design/tcp-udp' },
            { text: '৯. HTTP/1.1, 2, 3 আর HTTPS', link: '/system-design/http-https' },
            { text: '১০. API Design: REST, GraphQL, gRPC', link: '/system-design/api-design' },
            { text: '১১. Idempotency: দুবার চাপলেও একবার', link: '/system-design/idempotency' },
            { text: '১২. Real-time: Polling, SSE, WebSocket, Webhook', link: '/system-design/realtime' },
            { text: '১৩. Load Balancer: কে কোন লাইনে', link: '/system-design/load-balancing' },
            { text: '১৪. Proxy, Reverse Proxy ও API Gateway', link: '/system-design/proxy-gateway' },
            { text: '🛠 Project ও Revision', link: '/system-design/part-2-review' },
          ]
        },
        {
          text: 'Part 3: Database',
          collapsed: true,
          items: [
            { text: '১৫. Database বাছা: SQL, NoSQL আর বাকিরা', link: '/system-design/choosing-database' },
            { text: '১৬. Index: B-tree আর LSM-tree', link: '/system-design/indexing' },
            { text: '১৭. Transaction, ACID ও Isolation', link: '/system-design/transactions' },
            { text: '১৮. Replication: খাতার copy', link: '/system-design/replication' },
            { text: '১৯. Sharding: খাতা ভাগ করা', link: '/system-design/sharding' },
            { text: '২০. Consistent Hashing: কম নড়াচড়ায় ভাগ', link: '/system-design/consistent-hashing' },
            { text: '২১. ফাইল আর খোঁজা: Object Storage ও Search', link: '/system-design/blob-search' },
            { text: '🛠 Project ও Revision', link: '/system-design/part-3-review' },
          ]
        },
        {
          text: 'Part 4: Cache ও CDN',
          collapsed: true,
          items: [
            { text: '২২. Cache: হাতের কাছে রাখা', link: '/system-design/caching' },
            { text: '২৩. লেখার সময় Cache: চার নিয়ম', link: '/system-design/cache-writes' },
            { text: '২৪. কাকে ফেলব: LRU, LFU আর বন্ধুরা', link: '/system-design/cache-eviction' },
            { text: '২৫. Cache যখন বিপদ আনে', link: '/system-design/cache-problems' },
            { text: '২৬. CDN: কাছের দোকান থেকে', link: '/system-design/cdn' },
            { text: '🛠 Project ও Revision', link: '/system-design/part-4-review' },
          ]
        },
        {
          text: 'Part 5: Distributed System',
          collapsed: true,
          items: [
            { text: '২৭. CAP আর PACELC', link: '/system-design/cap-theorem' },
            { text: '২৮. Consistency-র স্তর ও Quorum', link: '/system-design/consistency' },
            { text: '২৯. সময়: ঘড়ি বিশ্বাস করবেন না', link: '/system-design/clocks' },
            { text: '৩০. Consensus ও Raft: সবাই একমত', link: '/system-design/consensus' },
            { text: '৩১. Distributed Lock: এক সময়ে একজন', link: '/system-design/distributed-locks' },
            { text: '৩২. Saga ও Outbox: অনেক জায়গায় এক কাজ', link: '/system-design/distributed-transactions' },
            { text: '৩৩. Bloom Filter আর বন্ধুরা: প্রায় ঠিক, অনেক সস্তা', link: '/system-design/probabilistic' },
            { text: '🛠 Project ও Revision', link: '/system-design/part-5-review' },
          ]
        },
        {
          text: 'Part 6: Queue, Event ও Big Data',
          collapsed: true,
          items: [
            { text: '৩৪. Message Queue: পরে করব, ভুলব না', link: '/system-design/message-queues' },
            { text: '৩৫. Kafka-র মতো Log: পড়লেও মোছে না', link: '/system-design/event-log' },
            { text: '৩৬. Event-Driven: CQRS ও Event Sourcing', link: '/system-design/event-driven' },
            { text: '৩৭. Big Data: MapReduce, OLAP আর Warehouse', link: '/system-design/batch-processing' },
            { text: '৩৮. Stream Processing: চলতে চলতে হিসাব', link: '/system-design/stream-processing' },
            { text: '🛠 Project ও Revision', link: '/system-design/part-6-review' },
          ]
        },
        {
          text: 'Part 7: Architecture ও নির্ভরযোগ্যতা',
          collapsed: true,
          items: [
            { text: '৩৯. Monolith না Microservices', link: '/system-design/microservices' },
            { text: '৪০. না থামিয়ে বদলানো: Strangler, Expand-Contract', link: '/system-design/migration' },
            { text: '৪১. Timeout, Retry, Circuit Breaker', link: '/system-design/fault-tolerance' },
            { text: '৪২. Rate Limiting: কতটুকু পর্যন্ত', link: '/system-design/rate-limiting' },
            { text: '৪৩. Observability: Log, Metric, Trace', link: '/system-design/observability' },
            { text: '৪৪. Alert, SLO ও দুর্ঘটনা সামলানো', link: '/system-design/alerting' },
            { text: '৪৫. পরিচয় আর অনুমতি: Session, JWT, OAuth', link: '/system-design/auth' },
            { text: '৪৬. Encryption, Hash ও ডেটা বাঁচানো', link: '/system-design/encryption' },
            { text: '৪৭. Multi-Region ও Disaster Recovery', link: '/system-design/multi-region' },
            { text: '৪৮. Trade-off: কী পাচ্ছি, কী দিচ্ছি', link: '/system-design/tradeoffs' },
            { text: '🛠 Project ও Revision', link: '/system-design/part-7-review' },
          ]
        },
        {
          text: 'Part 8: Low Level Design',
          collapsed: true,
          items: [
            { text: '৪৯. LLD কী: বাক্সের ভেতরে ঢোকা', link: '/system-design/lld-intro' },
            { text: '৫০. SOLID: বদলানো সহজ রাখার পাঁচ নিয়ম', link: '/system-design/solid' },
            { text: '৫১. Design Pattern: চেনা ব্যথার চেনা ওষুধ', link: '/system-design/lld-patterns' },
            { text: '৫২. LLD-তে Concurrency: একসাথে দুজন', link: '/system-design/lld-concurrency' },
            { text: '৫৩. LLD ১: Tic-Tac-Toe', link: '/system-design/tic-tac-toe' },
            { text: '৫৪. LLD ২: Parking Lot', link: '/system-design/parking-lot' },
            { text: '৫৫. LLD ৩: Lift', link: '/system-design/elevator' },
            { text: '৫৬. LLD ৪: সিনেমার টিকিট', link: '/system-design/movie-ticket' },
            { text: '৫৭. LLD ৫: Splitwise, খরচ ভাগ', link: '/system-design/splitwise' },
            { text: '৫৮. LLD ৬: Food Delivery, অর্ডারের জীবন', link: '/system-design/food-delivery' },
            { text: '৫৯. LLD ৭: Logging Framework', link: '/system-design/logging-framework' },
            { text: '🛠 Project ও Revision', link: '/system-design/part-8-review' },
          ]
        },
        {
          text: 'Part 9: বিখ্যাত Design',
          collapsed: true,
          items: [
            { text: '৬০. ৪৫ মিনিটে একটি Design', link: '/system-design/interview-framework' },
            { text: '৬১. Short URL বানাই', link: '/system-design/url-shortener' },
            { text: '৬২. অনন্য id, কারও সঙ্গে কথা না বলে', link: '/system-design/unique-id' },
            { text: '৬৩. Key-Value Store: Redis আর Dynamo-র ভেতরে', link: '/system-design/key-value-store' },
            { text: '৬৪. Notification Service', link: '/system-design/notification-service' },
            { text: '৬৫. News Feed: Facebook, Instagram, Twitter', link: '/system-design/news-feed' },
            { text: '৬৬. Chat: WhatsApp, Messenger', link: '/system-design/chat' },
            { text: '৬৭. YouTube, Netflix ও Spotify', link: '/system-design/video-streaming' },
            { text: '৬৮. কাছের দোকান: Yelp, Google Maps', link: '/system-design/proximity' },
            { text: '৬৯. Ride Sharing: Uber, Pathao', link: '/system-design/ride-sharing' },
            { text: '🛠 Project ও Revision', link: '/system-design/part-9-review' },
          ]
        },
        {
          text: 'Part 10: কঠিন Design ও Interview',
          collapsed: true,
          items: [
            { text: '৭০. Google Docs: একসাথে একই লাইনে', link: '/system-design/google-docs' },
            { text: '৭১. Web Crawler', link: '/system-design/web-crawler' },
            { text: '৭২. Autocomplete: প্রতি অক্ষরে উত্তর', link: '/system-design/autocomplete' },
            { text: '৭৩. Job Scheduler: ঠিক সময়ে, একবার', link: '/system-design/job-scheduler' },
            { text: '৭৪. Payment: এক টাকারও ভুল নয়', link: '/system-design/payment' },
            { text: '৭৫. AI App: LLM-এর চারপাশের design', link: '/system-design/ai-app' },
            { text: '৭৬. Interview: প্রশ্ন, উত্তর, আর শেষ কথা', link: '/system-design/interview' },
          ]
        },
      ],
      '/kafka/': [
        {
          text: 'Apache Kafka',
          collapsed: false,
          items: [
            { text: 'Kafka Roadmap', link: '/kafka/' },
            { text: 'Module 1: Introduction', link: '/kafka/introduction' },
            { text: 'Module 2: Components', link: '/kafka/components' },
            { text: 'Module 3: Installation', link: '/kafka/installation' },
            { text: 'Module 4: CLI', link: '/kafka/cli' },
            { text: 'Module 5: Configurations', link: '/kafka/configurations' },
            { text: 'Module 6: Architecture', link: '/kafka/architecture' },
            { text: 'Module 7: Performance', link: '/kafka/performance' },
            { text: 'Module 8: GUI Tools', link: '/kafka/gui-tools' },
            { text: 'Module 9: Security', link: '/kafka/security' },
            { text: 'Module 10: Multi-node Setup', link: '/kafka/multi-node-cluster' },
          ]
        }
      ],
      '/rabbitmq/': [
        {
          text: 'RabbitMQ',
          collapsed: false,
          items: [
            { text: 'RabbitMQ Roadmap', link: '/rabbitmq/' },
            { text: 'Module 1: Introduction', link: '/rabbitmq/introduction' },
            { text: 'Module 2: Installation', link: '/rabbitmq/installation' },
            { text: 'Module 3: Core Concepts', link: '/rabbitmq/core-concepts' },
            { text: 'Module 4: Exchanges & Routing', link: '/rabbitmq/exchanges-routing' },
            { text: 'Module 5: Message Patterns', link: '/rabbitmq/message-patterns' },
            { text: 'Module 6: Clustering', link: '/rabbitmq/clustering' },
            { text: 'Module 7: Management', link: '/rabbitmq/management-monitoring' },
            { text: 'Module 8: Security', link: '/rabbitmq/security' },
            { text: 'Module 9: Performance', link: '/rabbitmq/performance' },
            { text: 'Module 10: Best Practices', link: '/rabbitmq/best-practices' },
          ]
        }
      ],
      '/os/': [
        {
          text: 'Foundations',
          collapsed: false,
          items: [
            { text: 'Introduction', link: '/os/' },
            { text: 'Foundations', link: '/os/foundations' },
            { text: 'Processes & Threads', link: '/os/processes-threads' },
            { text: 'Concurrency & Synchronization', link: '/os/concurrency-sync' },
            { text: 'Memory Management', link: '/os/memory-management' },
            { text: 'File Systems & Storage', link: '/os/file-systems' },
            { text: 'I/O & Device Management', link: '/os/io-device-management' },
            { text: 'Security & Protection', link: '/os/security-protection' },
            { text: 'Distributed OS Concepts', link: '/os/distributed-concepts' },
            { text: 'Advanced Topics', link: '/os/advanced-topics' },
          ]
        },
        {
          text: 'Projects',
          collapsed: false,
          items: [
            { text: 'Write a Simple Shell', link: '/os/project-simple-shell' },
            { text: 'Implement a Virtual Memory Manager', link: '/os/project-vm-manager' },
            { text: 'Mini OS Kernel (Educational)', link: '/os/project-mini-kernel' },
            { text: 'Build a Process Scheduler Simulator', link: '/os/project-process-scheduler' },
            { text: 'File System Simulation Project', link: '/os/project-file-system' },
          ]
        },
        {
          text: 'Interview Preparation',
          collapsed: false,
          items: [
            { text: 'OS Fundamentals Q&A', link: '/os/interview-qa' },
            { text: 'Processes & Threads Q&A', link: '/os/interview-processes-threads' },
            { text: 'Deadlocks & Synchronization Q&A', link: '/os/interview-deadlocks' },
            { text: 'File System & Disk Q&A', link: '/os/interview-filesystem' },
            { text: 'Scheduling Case Studies', link: '/os/interview-scheduling-case-studies' },
          ]
        }
      ],
      '/git/': [
        { text: '📖 বই পরিচিতি ও সূচিপত্র', link: '/git/' },
        {
          text: 'Part 1: Git Basics',
          collapsed: false,
          items: [
            { text: '১. Git কী, আর প্রথম Commit', link: '/git/foundations' },
            { text: '২. তিন ঘর: Working, Staging, Repository', link: '/git/staging' },
            { text: '৩. ইতিহাস পড়া: log, diff, show, blame', link: '/git/history' },
            { text: '৪. .gitignore: কী রাখব, কী রাখব না', link: '/git/gitignore' },
            { text: '৫. ভালো Commit লেখা', link: '/git/best-practices' },
            { text: '🛠 Project ও Revision', link: '/git/part-1-review' },
          ]
        },
        {
          text: 'Part 2: Branch ও Undo',
          collapsed: true,
          items: [
            { text: '৬. Branch ও Merge', link: '/git/branching-merging' },
            { text: '৭. Merge Conflict মেটানো', link: '/git/merge-conflicts' },
            { text: '৮. ভুল ফেরানো: restore, reset, revert', link: '/git/undoing-cleaning' },
            { text: '৯. Stash ও Worktree: মাঝপথে অন্য কাজ', link: '/git/stash-worktree' },
            { text: '১০. Rebase: ইতিহাস গোছানো', link: '/git/rebase' },
            { text: '১১. হারানো কাজ উদ্ধার: Reflog', link: '/git/reflog' },
            { text: '🛠 Project ও Revision', link: '/git/part-2-review' },
          ]
        },
        {
          text: 'Part 3: GitHub ও Team',
          collapsed: true,
          items: [
            { text: '১২. Remote: clone, fetch, pull, push', link: '/git/remote-repositories' },
            { text: '১৩. GitHub শুরু: SSH, token, 2FA', link: '/git/github-ssh' },
            { text: '১৪. Pull Request ও Code Review', link: '/git/pull-request' },
            { text: '১৫. Open Source-এ অবদান', link: '/git/open-source' },
            { text: '১৬. Team Workflow: Gitflow, Trunk, Monorepo', link: '/git/collaboration-workflows' },
            { text: '১৭. Tag, Version ও Release', link: '/git/tags-releases' },
            { text: '🛠 Project ও Revision', link: '/git/part-3-review' },
          ]
        },
        {
          text: 'Part 4: Automation ও Advanced',
          collapsed: true,
          items: [
            { text: '১৮. Config ও Alias: নিজের মতো করে সাজানো', link: '/git/config-alias' },
            { text: '১৯. Git Hooks: নিজে চলা পাহারাদার', link: '/git/hooks' },
            { text: '২০. GitHub Actions: CI/CD', link: '/git/github-actions' },
            { text: '২১. গোয়েন্দাগিরি: Bisect, Blame ও Cherry-pick', link: '/git/cherry-pick-bisect' },
            { text: '২২. Submodule, Subtree ও Large File', link: '/git/submodules-lfs' },
            { text: '২৩. Git-এর ভেতর: Object, Ref ও HEAD', link: '/git/advanced' },
            { text: '২৪. Git নিরাপত্তা: ফাঁস হওয়া Secret ও সন্দেহজনক Commit', link: '/git/security' },
            { text: '🛠 Project ও Revision', link: '/git/part-4-review' },
          ]
        },
        {
          text: 'Part 5: Project ও Interview',
          collapsed: true,
          items: [
            { text: '২৫. পাঁচটি প্রজেক্ট: হাতে-কলমে', link: '/git/projects' },
            { text: '২৬. Git Interview: প্রশ্ন ও উত্তর', link: '/git/interview' },
          ]
        },
      ],
      '/dsa/': [
        { text: '📖 বই পরিচিতি ও সূচিপত্র', link: '/dsa/' },
        {
          text: 'Part 1: Big O ও ভিত্তি',
          collapsed: false,
          items: [
            { text: '১. DSA কী, আর সমস্যা ভাঙার পদ্ধতি', link: '/dsa/intro' },
            { text: '২. Big O: কোড কত দ্রুত বাড়ে', link: '/dsa/big-o-notation' },
            { text: '৩. Space: মেমরির হিসাব', link: '/dsa/space-complexity' },
            { text: '৪. দরকারি গণিত: GCD, Prime, Modulo', link: '/dsa/mathematics' },
            { text: '৫. Bit Manipulation: ০ আর ১-এর কৌশল', link: '/dsa/bit-manipulation' },
            { text: '🛠 Project ও Revision', link: '/dsa/part-1-review' },
          ]
        },
        {
          text: 'Part 2: Array ও String',
          collapsed: true,
          items: [
            { text: '৬. Array: পাশাপাশি ঘরের সারি', link: '/dsa/arrays-intro' },
            { text: '৭. একবার ঘুরেই উত্তর', link: '/dsa/array-problems-basic' },
            { text: '৮. Two Pointer: দুই দিক থেকে দুই আঙুল', link: '/dsa/two-pointer' },
            { text: '৯. Sliding Window: চলন্ত জানালা', link: '/dsa/sliding-window' },
            { text: '১০. Prefix Sum: জমার খাতা', link: '/dsa/prefix-sum-technique' },
            { text: '১১. Kadane: ধরে রাখব, না নতুন শুরু?', link: '/dsa/kadanes-algorithm' },
            { text: '১২. Matrix: সারি আর কলাম', link: '/dsa/matrix-2d-arrays' },
            { text: '১৩. String-এর ভেতরে', link: '/dsa/strings-basics' },
            { text: '১৪. লেখার ভেতরে লেখা খোঁজা', link: '/dsa/string-pattern-matching' },
            { text: '১৫. String-এর বিখ্যাত প্রশ্ন', link: '/dsa/string-advanced-problems' },
            { text: '🛠 Project ও Revision', link: '/dsa/part-2-review' },
          ]
        },
        {
          text: 'Part 3: Hashing ও Recursion',
          collapsed: true,
          items: [
            { text: '১৬. Hash Table: এক লাফে খুঁজে পাওয়া', link: '/dsa/hashing-intro' },
            { text: '১৭. Hashing-এর কৌশল: "আগে দেখেছি কি?"', link: '/dsa/hashing-problems' },
            { text: '১৮. Recursion: নিজেকে ডাকা', link: '/dsa/recursion-fundamentals' },
            { text: '১৯. Recursion-এ হাত পাকানো', link: '/dsa/recursion-problems' },
            { text: '২০. Backtracking: চেষ্টা, ভুল, ফিরে আসা', link: '/dsa/backtracking-intro' },
            { text: '🛠 Project ও Revision', link: '/dsa/part-3-review' },
          ]
        },
        {
          text: 'Part 4: Search ও Sort',
          collapsed: true,
          items: [
            { text: '২১. Binary Search: অর্ধেক করে খোঁজা', link: '/dsa/searching-basic' },
            { text: '২২. উত্তরের উপর Binary Search', link: '/dsa/binary-search-answer' },
            { text: '২৩. সহজ তিন Sort: Bubble, Selection, Insertion', link: '/dsa/sorting-basic' },
            { text: '২৪. Merge Sort ও Quick Sort', link: '/dsa/merge-quick-sort' },
            { text: '🛠 Project ও Revision', link: '/dsa/part-4-review' },
          ]
        },
        {
          text: 'Part 5: Linked List, Stack ও Queue',
          collapsed: true,
          items: [
            { text: '২৫. Linked List: হাতে হাত ধরা সারি', link: '/dsa/linked-list-singly' },
            { text: '২৬. Linked List-এর বিখ্যাত প্রশ্ন', link: '/dsa/linked-list-problems' },
            { text: '২৭. Doubly ও Circular, আর LRU Cache', link: '/dsa/linked-list-doubly' },
            { text: '২৮. Stack: শেষে আসা, আগে যাওয়া', link: '/dsa/stack-basics' },
            { text: '২৯. Stack-এর কৌশল: ব্র্যাকেট থেকে Histogram', link: '/dsa/stack-problems' },
            { text: '৩০. Queue ও Deque: লাইনে দাঁড়ানো', link: '/dsa/queue-basics' },
            { text: '৩১. Queue-এর কৌশল', link: '/dsa/queue-problems' },
            { text: '🛠 Project ও Revision', link: '/dsa/part-5-review' },
          ]
        },
        {
          text: 'Part 6: Tree ও Heap',
          collapsed: true,
          items: [
            { text: '৩২. Tree: শাখায় শাখায় ডেটা', link: '/dsa/tree-basics' },
            { text: '৩৩. Tree-তে হাঁটার চার পথ', link: '/dsa/binary-tree-traversals' },
            { text: '৩৪. Binary Tree-র বিখ্যাত প্রশ্ন', link: '/dsa/binary-tree-problems' },
            { text: '৩৫. Binary Search Tree', link: '/dsa/binary-search-tree' },
            { text: '৩৬. AVL Tree: নিজে সোজা হওয়া গাছ', link: '/dsa/avl-tree' },
            { text: '৩৭. Heap ও Priority Queue', link: '/dsa/heap-data-structure' },
            { text: '৩৮. Heap-এর কৌশল: সেরা k, চলন্ত মাঝখান', link: '/dsa/heap-operations-problems' },
            { text: '৩৯. Trie: শব্দের গাছ', link: '/dsa/trie' },
            { text: '🛠 Project ও Revision', link: '/dsa/part-6-review' },
          ]
        },
        {
          text: 'Part 7: Graph',
          collapsed: true,
          items: [
            { text: '৪০. Graph: সম্পর্কের জাল', link: '/dsa/graph-basics' },
            { text: '৪১. BFS ও DFS: ঢেউ আর সুড়ঙ্গ', link: '/dsa/graph-traversal' },
            { text: '৪২. Topological Sort: আগে কোনটি?', link: '/dsa/topological-sort' },
            { text: '৪৩. সবচেয়ে ছোট পথ: Dijkstra ও বন্ধুরা', link: '/dsa/shortest-path' },
            { text: '৪৪. Union-Find ও Minimum Spanning Tree', link: '/dsa/union-find-mst' },
            { text: '🛠 Project ও Revision', link: '/dsa/part-7-review' },
          ]
        },
        {
          text: 'Part 8: DP, Greedy ও Interview',
          collapsed: true,
          items: [
            { text: '৪৫. Greedy: এখন যা সেরা, তা-ই নাও', link: '/dsa/greedy' },
            { text: '৪৬. Dynamic Programming: একই কাজ দুবার নয়', link: '/dsa/dp-intro' },
            { text: '৪৭. DP: Knapsack, Coin, LIS', link: '/dsa/dp-problems' },
            { text: '৪৮. DP: দুই লেখা ও Grid', link: '/dsa/dp-strings' },
            { text: '৪৯. Segment Tree ও Fenwick Tree', link: '/dsa/segment-tree' },
            { text: '৫০. কোন প্রশ্নে কোন কৌশল', link: '/dsa/interview-patterns' },
            { text: '🛠 Project ও Revision', link: '/dsa/part-8-review' },
          ]
        }
      ],
    },
    socialLinks: [
      { icon: 'github', link: 'https://github.com/riponahmed2201' },
      { icon: 'linkedin', link: 'https://www.linkedin.com/in/md-ripon-mia1' },
      { icon: 'youtube', link: 'https://youtube.com/@riponahmed2201' },
    ],
    footer: {
      message: 'কোড পরিচয় (CodePorichoy)',
      copyright: 'Copyright © 2026-present Md. Ripon Mia'
    }
  }
})
