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
      { text: 'AI Engineering', link: '/ai-engineering/' }
    ],
    sidebar: {
      '/ai-engineering/': [
        {
          text: 'AI Engineering Roadmap',
          collapsed: false,
          items: [
            { text: '🧭 Overview & Learning Path', link: '/ai-engineering/' },
          ]
        },
        {
          text: 'Foundation & Core',
          collapsed: false,
          items: [
            { text: '01. Python for AI & Async', link: '/ai-engineering/01-python-async' },
            { text: '02. LLM Core & Prompting', link: '/ai-engineering/02-llm-core-prompting' },
          ]
        },
        {
          text: 'Frameworks & RAG',
          collapsed: false,
          items: [
            { text: '03. LangChain & LlamaIndex', link: '/ai-engineering/03-langchain-llamaindex' },
            { text: '04. Advanced RAG & Vector DBs', link: '/ai-engineering/04-advanced-rag' },
            { text: '05. Open-Source LLMs & Fine-Tuning', link: '/ai-engineering/05-finetuning-local-llms' },
          ]
        },
        {
          text: 'Agents, Automation & LLMOps',
          collapsed: false,
          items: [
            { text: '06. Agentic AI & LangGraph', link: '/ai-engineering/06-agentic-langgraph' },
            { text: '07. Enterprise AI Automation', link: '/ai-engineering/07-enterprise-automation' },
            { text: '08. Production AI & LLMOps', link: '/ai-engineering/08-production-llmops' },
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
        {
          text: 'TypeScript Roadmap',
          collapsed: false,
          items: [
            { text: 'Introduction', link: '/typescript/' },
            { text: 'Prerequisites', link: '/typescript/beginner' },
            { text: 'Getting Started', link: '/typescript/getting-started' },
            { text: 'Basic Types', link: '/typescript/basic-types' },
            { text: 'Functions', link: '/typescript/functions' },
            { text: 'Objects & Interfaces', link: '/typescript/objects-and-interfaces' },
          ]
        },
        {
          text: 'Phase 2: Intermediate',
          collapsed: false,
          items: [
            { text: 'Advanced Types', link: '/typescript/advanced-types' },
            { text: 'Classes', link: '/typescript/classes' },
            { text: 'Generics', link: '/typescript/generics' },
            { text: 'Modules & Namespaces', link: '/typescript/modules-and-namespaces' },
          ]
        },
        {
          text: 'Phase 3: Advanced',
          collapsed: false,
          items: [
            { text: 'Advanced Type Features', link: '/typescript/advanced-type-features' },
            { text: 'Utility Types', link: '/typescript/utility-types' },
          ]
        },
        {
          text: 'Expert Level',
          collapsed: true,
          items: [
            { text: 'Coming Soon...', link: '#' },
          ]
        }
      ],
      '/networking/': [
        {
          text: 'Level 1: Beginner',
          items: [
            { text: 'Networking Introduction', link: '/networking/' },
            { text: 'Networking Basics', link: '/networking/basics' },
            { text: 'Cables & Standards', link: '/networking/cables' },
            { text: 'OSI Model Deep-Dive', link: '/networking/osi-model' },
            { text: 'TCP/IP Model', link: '/networking/tcp-ip-model' },
            { text: 'IPv4 Addressing', link: '/networking/ipv4' },
            { text: 'Subnetting Basics', link: '/networking/subnetting' },
            { text: 'MAC Addressing', link: '/networking/mac-addressing' },
            { text: 'Network Commands', link: '/networking/commands' },
            { text: 'Network Ports', link: '/networking/ports' },
            { text: 'DNS Basics', link: '/networking/dns-basics' },
            { text: 'DHCP Basics', link: '/networking/dhcp-basics' },
          ]
        },
        {
          text: 'Level 2: Intermediate',
          collapsed: false,
          items: [
            { text: 'Advanced Subnetting', link: '/networking/advanced-subnetting' },
            { text: 'IPv6 Deep-Dive', link: '/networking/ipv6' },
            { text: 'Switching Concepts', link: '/networking/switching' },
            { text: 'VLANs & Trunking', link: '/networking/vlans' },
            { text: 'Spanning Tree (STP)', link: '/networking/stp' },
            { text: 'Link Aggregation (LACP)', link: '/networking/etherchannel' },
            { text: 'Routing Fundamentals', link: '/networking/routing-basics' },
            { text: 'Distance Vector (RIP/EIGRP)', link: '/networking/routing-distance-vector' },
            { text: 'Link-State (OSPF)', link: '/networking/routing-link-state' },
            { text: 'Path Vector (BGP)', link: '/networking/bgp-basics' },
            { text: 'Access Control Lists (ACL)', link: '/networking/acls' },
          ]
        }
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
        {
          text: 'Level 1: Foundation',
          collapsed: false,
          items: [
            { text: 'Introduction', link: '/docker/' },
            { text: 'Containerization Fundamentals', link: '/docker/basics' },
            { text: 'Docker Introduction', link: '/docker/intro' },
            { text: 'Docker Architecture', link: '/docker/architecture' },
            { text: 'Docker Installation', link: '/docker/installation' },
            { text: 'Docker CLI Basics', link: '/docker/cli-basics' },
            { text: 'Working with Docker Images', link: '/docker/images' },
            { text: 'Docker Image Commands', link: '/docker/image-commands' },
            { text: 'Running Containers', link: '/docker/containers' },
            { text: 'Container Lifecycle', link: '/docker/lifecycle' },
            { text: 'Container Management', link: '/docker/container-management' },
            { text: 'Container Interaction', link: '/docker/interaction' },
            { text: 'Port Mapping', link: '/docker/ports' },
            { text: 'Environment Variables', link: '/docker/env-vars' },
            { text: 'Docker Hub', link: '/docker/hub' },
          ]
        },
        {
          text: 'Level 2: Intermediate',
          collapsed: true,
          items: [
            { text: 'Dockerfile Basics', link: '/docker/dockerfile-basics' },
            { text: 'Dockerfile Instructions 1', link: '/docker/dockerfile-instructions-p1' },
            { text: 'Dockerfile Instructions 2', link: '/docker/dockerfile-instructions-p2' },
            { text: 'Building Images', link: '/docker/build-images' },
            { text: 'Multi-Stage Builds', link: '/docker/multi-stage-builds' },
            { text: 'Docker Volumes', link: '/docker/volumes' },
            { text: 'Volume Commands', link: '/docker/volume-commands' },
            { text: 'Bind Mounts', link: '/docker/bind-mounts' },
            { text: 'Docker Networks', link: '/docker/networking' },
            { text: 'Network Commands', link: '/docker/network-commands' },
            { text: 'Container Networking', link: '/docker/container-networking' },
            { text: 'Docker Compose Intro', link: '/docker/docker-compose-intro' },
            { text: 'Compose File Structure', link: '/docker/docker-compose-structure' },
            { text: 'Compose Commands', link: '/docker/docker-compose-commands' },
            { text: 'Compose Services', link: '/docker/docker-compose-services' },
            { text: 'Compose Networks & Volumes', link: '/docker/docker-compose-networks-volumes' },
            { text: 'Compose Advanced', link: '/docker/docker-compose-advanced' },
            { text: 'Container Logs', link: '/docker/container-logs' },
            { text: 'Resource Management', link: '/docker/resource-management' },
          ]
        },
        {
          text: 'Level 3: Advanced',
          collapsed: true,
          items: [
            { text: 'Dockerfile Best Practices', link: '/docker/dockerfile-best-practices' },
            { text: '.dockerignore File', link: '/docker/dockerignore' },
            { text: 'Image Optimization', link: '/docker/image-optimization' },
            { text: 'Alpine Linux Images', link: '/docker/alpine' },
            { text: 'Distroless Images', link: '/docker/distroless' },
            { text: 'Security Basics', link: '/docker/security-basics' },
            { text: 'USER Instruction', link: '/docker/user-instruction' },
            { text: 'Security Scanning', link: '/docker/security-scanning' },
            { text: 'Docker Secrets', link: '/docker/secrets' },
            { text: 'Health Checks', link: '/docker/healthchecks' },
            { text: 'Docker Registry', link: '/docker/registry' },
            { text: 'Harbor Registry', link: '/docker/harbor' },
            { text: 'Tagging Strategy', link: '/docker/tagging-strategy' },
            { text: 'Docker Context', link: '/docker/context' },
            { text: 'Docker BuildKit', link: '/docker/buildkit' },
            { text: 'Cache Optimization', link: '/docker/cache-optimization' },
            { text: 'Docker Plugins', link: '/docker/plugins' },
            { text: 'Docker APIs', link: '/docker/apis' },
            { text: 'Monitoring Containers', link: '/docker/project-monitoring-stack' },
            { text: 'Orchestration Intro', link: '/docker/orchestration-intro' },
          ]
        },
        {
          text: 'Level 4: Expert',
          collapsed: true,
          items: [
            { text: 'Docker Swarm Basics', link: '/docker/swarm-basics' },
            { text: 'Swarm Cluster Setup', link: '/docker/swarm-setup' },
            { text: 'Swarm Services', link: '/docker/swarm-services' },
            { text: 'Service Deployment', link: '/docker/swarm-deployment' },
            { text: 'Swarm Networks', link: '/docker/swarm-networks' },
            { text: 'Swarm Volumes', link: '/docker/swarm-volumes' },
            { text: 'Stack Deployment', link: '/docker/swarm-stack' },
            { text: 'Updates & Rollbacks', link: '/docker/swarm-updates' },
            { text: 'Secrets in Swarm', link: '/docker/swarm-secrets' },
            { text: 'Configs in Swarm', link: '/docker/swarm-configs' },
            { text: 'Service Constraints', link: '/docker/swarm-constraints' },
            { text: 'Docker vs Kubernetes', link: '/docker/docker-vs-k8s' },
            { text: 'Desktop Kubernetes', link: '/docker/docker-desktop-k8s' },
            { text: 'Compose to Kubernetes', link: '/docker/compose-to-k8s' },
            { text: 'CI/CD with Docker', link: '/docker/cicd' },
            { text: 'Docker in Production', link: '/docker/production' },
            { text: 'Performance Tuning', link: '/docker/performance' },
            { text: 'Advanced Networking', link: '/docker/advanced-networking' },
            { text: 'Multi-Arch Images', link: '/docker/multi-arch' },
            { text: 'Content Trust', link: '/docker/content-trust' },
            { text: 'Rootless Docker', link: '/docker/rootless' },
            { text: 'Troubleshooting', link: '/docker/troubleshooting' },
            { text: 'Debugging Tools', link: '/docker/debugging-tools' },
            { text: 'Container Standards', link: '/docker/container-standards' },
            { text: 'Docker Alternatives', link: '/docker/alternatives' },
            { text: 'Docker on Windows', link: '/docker/windows' },
            { text: 'Docker on macOS', link: '/docker/macos' },
          ]
        },
        {
          text: 'Projects',
          collapsed: true,
          items: [
            { text: 'Static Website', link: '/docker/project-static-website' },
            { text: 'Node.js App', link: '/docker/project-nodejs-app' },
            { text: 'Python Flask App', link: '/docker/project-flask-app' },
            { text: 'WordPress', link: '/docker/project-wordpress' },
            { text: 'Database Container', link: '/docker/project-database' },
            { text: 'MERN Stack', link: '/docker/project-mern' },
            { text: 'Microservices Demo', link: '/docker/project-microservices' },
            { text: 'CI/CD Pipeline', link: '/docker/project-cicd' },
            { text: 'Reverse Proxy', link: '/docker/project-reverse-proxy' },
            { text: 'ELK Stack', link: '/docker/project-elk-stack' },
            { text: 'Redis Cache', link: '/docker/project-redis' },
          ]
        }
      ],
      '/nodejs/': [
        {
          text: 'Level 1: Foundation (Beginner)',
          collapsed: false,
          items: [
            { text: 'Introduction', link: '/nodejs/' },
            { text: 'Prerequisites & Setup', link: '/nodejs/prerequisites' },
            { text: 'JavaScript Fundamentals', link: '/nodejs/js-fundamentals' },
            { text: 'ES6+ Advanced JS', link: '/nodejs/es6-advanced' },
            { text: 'Core Concepts', link: '/nodejs/core-concepts' },
            { text: 'NPM & Packages', link: '/nodejs/npm' },
            { text: 'Built-in Modules', link: '/nodejs/built-in-modules' },
            { text: 'Beginner Projects', link: '/nodejs/beginner-projects' },
          ]
        },
        {
          text: 'Level 2: Intermediate',
          collapsed: true,
          items: [
            { text: 'Express.js Framework', link: '/nodejs/express' },
            { text: 'RESTful API Development', link: '/nodejs/rest-api' },
            { text: 'Database Integration', link: '/nodejs/database' },
            { text: 'Authentication & Security', link: '/nodejs/auth' },
            { text: 'Security Best Practices', link: '/nodejs/security' },
            { text: 'File Handling', link: '/nodejs/file-handling' },
            { text: 'Error Handling & Debugging', link: '/nodejs/error-handling' },
            { text: 'Intermediate Projects', link: '/nodejs/intermediate-projects' },
          ]
        },
        {
          text: 'Level 3: Advanced',
          collapsed: true,
          items: [
            { text: 'Advanced Express Patterns', link: '/nodejs/advanced-express' },
            { text: 'NestJS Framework', link: '/nodejs/nestjs' },
            { text: 'Prisma ORM', link: '/nodejs/prisma' },
            { text: 'Asynchronous Programming', link: '/nodejs/async-programming' },
            { text: 'Streams & Buffers', link: '/nodejs/streams-buffers' },
            { text: 'Real-time Communication', link: '/nodejs/realtime-communication' },
            { text: 'Testing & Quality Assurance', link: '/nodejs/testing-quality' },
          ]
        },
        {
          text: 'Level 4: Expert',
          collapsed: true,
          items: [
            { text: 'gRPC & tRPC', link: '/nodejs/grpc-trpc' },
          ]
        }
      ],
      '/system-design/': [
        {
          text: 'HLD: Fundamentals',
          collapsed: false,
          items: [
            { text: 'Introduction', link: '/system-design/' },
            { text: 'Serverless vs Serverfull', link: '/system-design/step-1-fundamentals/serverless-serverfull' },
            { text: 'Scaling (Horizontal vs Vertical)', link: '/system-design/step-1-fundamentals/scaling' },
            { text: 'Threads & Pages', link: '/system-design/step-1-fundamentals/threads-pages' },
            { text: 'How the Web Works', link: '/system-design/step-1-fundamentals/how-web-works' },
          ]
        },
        {
          text: 'HLD: Databases',
          collapsed: false,
          items: [
            { text: 'SQL vs NoSQL Databases', link: '/system-design/step-2-databases/sql-nosql' },
            { text: 'In-Memory Databases (Redis)', link: '/system-design/step-2-databases/in-memory-dbs' },
            { text: 'Data Replication & Migration', link: '/system-design/step-2-databases/replication-migration' },
            { text: 'Data Partitioning & Sharding', link: '/system-design/step-2-databases/partitioning-sharding' },
          ]
        },
        {
          text: 'HLD: Consistency & Availability',
          collapsed: false,
          items: [
            { text: 'Consistency & its Levels', link: '/system-design/step-3-consistency-availability/consistency-levels' },
            { text: 'Isolation & its Levels (ACID)', link: '/system-design/step-3-consistency-availability/isolation-levels' },
            { text: 'CAP Theorem Deep-Dive', link: '/system-design/step-3-consistency-availability/cap-theorem' },
          ]
        },
        {
          text: 'HLD: Cache & CDNs',
          collapsed: false,
          items: [
            { text: 'What is Cache?', link: '/system-design/step-4-cache/cache-basics' },
            { text: 'Cache Write Policies', link: '/system-design/step-4-cache/write-policies' },
            { text: 'Cache Replacement Policies', link: '/system-design/step-4-cache/replacement-policies' },
            { text: 'Content Delivery Network (CDNs)', link: '/system-design/step-4-cache/cdn' },
          ]
        },
        {
          text: 'HLD: Networking',
          collapsed: false,
          items: [
            { text: 'TCP vs UDP', link: '/system-design/step-5-networking/tcp-udp' },
            { text: 'HTTP (1/2/3) & HTTPS', link: '/system-design/step-5-networking/http-https' },
            { text: 'Web Sockets', link: '/system-design/step-5-networking/websockets' },
            { text: 'WebRTC & Video Streaming', link: '/system-design/step-5-networking/webrtc-streaming' },
          ]
        },
        {
          text: 'HLD: Load Balancers & Proxies',
          collapsed: false,
          items: [
            { text: 'Load Balancing Algorithms', link: '/system-design/step-6-load-balancers/load-balancers' },
            { text: 'Consistent Hashing', link: '/system-design/step-6-load-balancers/consistent-hashing' },
            { text: 'Proxy & Reverse Proxy', link: '/system-design/step-6-load-balancers/proxies' },
            { text: 'Rate Limiting', link: '/system-design/step-6-load-balancers/rate-limiting' },
          ]
        },
        {
          text: 'HLD: Message Queues',
          collapsed: false,
          items: [
            { text: 'Asynchronous processing', link: '/system-design/step-7-message-queues/kafka-rabbitmq' },
            { text: 'Publishers - Subscriber Model', link: '/system-design/step-7-message-queues/pub-sub' },
          ]
        },
        {
          text: 'HLD: Microservices',
          collapsed: false,
          items: [
            { text: 'Why microservices?', link: '/system-design/step-8-microservices/monoliths-microservices' },
            { text: 'Failure Management', link: '/system-design/step-8-microservices/failure-management' },
            { text: 'Containerization (Docker)', link: '/system-design/step-8-microservices/containerization-docker' },
            { text: 'Migrating to Microservices', link: '/system-design/step-8-microservices/migration-strategy' },
          ]
        },
        {
          text: 'HLD: Monitoring & Logging',
          collapsed: false,
          items: [
            { text: 'Logging & Metrics', link: '/system-design/step-9-monitoring/logging-metrics' },
            { text: 'Anomaly Detection', link: '/system-design/step-9-monitoring/anomaly-detection' },
          ]
        },
        {
          text: 'HLD: Security',
          collapsed: false,
          items: [
            { text: 'Auth Tokens', link: '/system-design/step-10-security/auth-tokens' },
            { text: 'SSO & OAuth', link: '/system-design/step-10-security/sso-oauth' },
            { text: 'Access Control Lists', link: '/system-design/step-10-security/access-control' },
            { text: 'Encryption', link: '/system-design/step-10-security/encryption' },
          ]
        },
        {
          text: 'HLD: Tradeoffs',
          collapsed: false,
          items: [
            { text: 'Push vs Pull Architecture', link: '/system-design/step-11-tradeoffs/push-pull' },
            { text: 'Consistency vs Availability', link: '/system-design/step-11-tradeoffs/consistency-availability' },
            { text: 'SQL vs NoSQL Tradeoffs', link: '/system-design/step-11-tradeoffs/sql-nosql-tradeoff' },
            { text: 'Performance Tradeoffs', link: '/system-design/step-11-tradeoffs/latency-tradeoffs' },
          ]
        },
        {
          text: 'LLD: Low Level Design',
          collapsed: false,
          items: [
            { text: 'LLD Introduction', link: '/system-design/lld/' },
            { text: 'OOP & SOLID', link: '/system-design/lld/oop-solid' },
            { text: 'Design Patterns', link: '/system-design/lld/design-patterns' },
            { text: 'Concurrency & Thread Safety', link: '/system-design/lld/concurrency' },
            { text: 'UML Diagrams', link: '/system-design/lld/uml' },
            { text: 'API Design & Clean Code', link: '/system-design/lld/api-design' },
            { text: 'Practical LLD Problems', link: '/system-design/lld/problems/' },
            { text: 'Tic-tac-toe', link: '/system-design/lld/problems/tic-tac-toe' },
            { text: 'Parking Lot', link: '/system-design/lld/problems/parking-lot' },
            { text: 'Movie Ticket Booking', link: '/system-design/lld/problems/movie-ticket' },
            { text: 'Splitwise', link: '/system-design/lld/problems/splitwise' },
            { text: 'Food Delivery', link: '/system-design/lld/problems/food-delivery' },
            { text: 'Notification System', link: '/system-design/lld/problems/notification' },
            { text: 'Elevator System', link: '/system-design/lld/problems/elevator' },
            { text: 'Logging Framework', link: '/system-design/lld/problems/logging-framework' },
            { text: 'Rate Limiter', link: '/system-design/lld/problems/rate-limiter' },
            { text: 'URL Shortener', link: '/system-design/lld/problems/url-shortener' },
          ]
        },
        {
          text: 'HLD: Practice',
          collapsed: false,
          items: [
            { text: 'Designing YouTube', link: '/system-design/step-12-practice/youtube' },
            { text: 'Designing Twitter', link: '/system-design/step-12-practice/twitter' },
            { text: 'Designing WhatsApp', link: '/system-design/step-12-practice/whatsapp' },
            { text: 'Designing Uber', link: '/system-design/step-12-practice/uber' },
          ]
        },
        {
          text: 'System Design Interview',
          collapsed: false,
          items: [
            { text: 'Interview Guide', link: '/system-design/interview/' },
            { text: 'Core Concepts Q&A', link: '/system-design/interview/core-concepts' },
            { text: 'Database & Storage', link: '/system-design/interview/database-storage' },
            { text: 'Database Scaling', link: '/system-design/interview/database-scaling' },
            { text: 'Caching & CDN', link: '/system-design/interview/caching' },
            { text: 'Networking', link: '/system-design/interview/networking' },
            { text: 'API Architecture & Design', link: '/system-design/interview/api-design' },
            { text: 'Asynchronous Systems', link: '/system-design/interview/asynchronous' },
            { text: 'System Design Tradeoffs', link: '/system-design/interview/tradeoffs' },
            { text: 'Distributed System Concepts', link: '/system-design/interview/distributed-systems' },
            { text: 'Microservices Patterns', link: '/system-design/interview/microservices' },
            { text: 'Big Data Processing', link: '/system-design/interview/big-data' },
            { text: 'Architectural Patterns', link: '/system-design/interview/architectural-patterns' },
            { text: 'Observability', link: '/system-design/interview/observability' },
            { text: 'System Security', link: '/system-design/interview/security' },
            { text: 'Interview Tips', link: '/system-design/interview/tips' },
          ]
        },
        {
          text: 'ডিজাইন প্রবলেমস (Design Problems)',
          collapsed: true,
          items: [
            { text: 'URL Shortener', link: '/system-design/interview/problems/url-shortener' },
            { text: 'WhatsApp', link: '/system-design/interview/problems/whatsapp' },
            { text: 'Instagram', link: '/system-design/interview/problems/instagram' },
            { text: 'Spotify', link: '/system-design/interview/problems/spotify' },
            { text: 'Youtube', link: '/system-design/interview/problems/youtube' },
            { text: 'Uber', link: '/system-design/interview/problems/uber' },
            { text: 'Twitter', link: '/system-design/interview/problems/twitter' },
            { text: 'Google Docs', link: '/system-design/interview/problems/google-docs' },
            { text: 'Proximity Service (Yelp)', link: '/system-design/interview/problems/proximity-service' },
            { text: 'Distributed Rate Limiter', link: '/system-design/interview/problems/rate-limiter' },
            { text: 'Web Crawler', link: '/system-design/interview/problems/web-crawler' },
            { text: 'Notification Service', link: '/system-design/interview/problems/notification-service' },
            { text: 'Distributed Key-Value Store', link: '/system-design/interview/problems/key-value-store' },
            { text: 'Distributed Job Scheduler', link: '/system-design/interview/problems/job-scheduler' },
            { text: 'Unique ID Generator', link: '/system-design/interview/problems/unique-id-generator' },
          ]
        }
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
