export interface Feed {
  id: string;
  title: string;
  description: string;
  url: string;
  icon?: string;
}

export interface Article {
  id: string;
  feedId: string;
  title: string;
  description: string;
  content?: string;
  author?: string;
  publishedAt: Date;
  updatedAt: Date;
  link: string;
  read: boolean;
  saved: boolean;
  isProcessed?: boolean;
}

export const MOCK_FEEDS: Feed[] = [
  {
    id: '9to5mac',
    title: '9to5Mac',
    description: 'Apple news, reviews, and more',
    url: 'https://9to5mac.com/feed/',
    icon: 'https://9to5mac.com/favicon.ico',
  },
  {
    id: 'the-verge',
    title: 'The Verge',
    description: 'Technology, Science, Art, and Culture',
    url: 'https://www.theverge.com/rss/index.xml',
    icon: 'https://www.theverge.com/favicon.ico',
  },
  {
    id: 'hn',
    title: 'Hacker News',
    description: 'Interesting tech stories and discussions',
    url: 'https://news.ycombinator.com/rss',
    icon: 'https://news.ycombinator.com/favicon.ico',
  },
  {
    id: 'techcrunch',
    title: 'TechCrunch',
    description: 'Breaking tech news and analysis',
    url: 'https://techcrunch.com/feed/',
    icon: 'https://icon.horse/icon/techcrunch.com',
  },
  {
    id: 'arstechnica',
    title: 'Ars Technica',
    description: 'Technology and culture',
    url: 'https://feeds.arstechnica.com/arstechnica/index',
    icon: 'https://arstechnica.com/favicon.ico',
  },
];

export const MOCK_ARTICLES: Article[] = [
  {
    id: '1',
    feedId: '9to5mac',
    title: 'Apple reveals new AI features coming to iPhone, iPad, Mac',
    description: 'Apple Intelligence arrives with iOS 18, bringing on-device AI capabilities',
    content: 'Apple introduced a series of new AI features that will transform how users interact with their devices. The new Apple Intelligence system brings on-device processing, ensuring privacy while delivering powerful AI capabilities. Users will be able to generate images, write with assistance, and get smarter summaries across their devices. These features will roll out gradually starting later this year, with more coming in 2025.',
    author: 'Chance Miller',
    publishedAt: new Date('2024-04-23T14:30:00'),
    link: 'https://9to5mac.com',
    read: false,
    updatedAt: new Date(),
    saved: false,
  },
  {
    id: '2',
    feedId: 'the-verge',
    title: 'The best tech deals this week',
    description: 'Great discounts on laptops, tablets, and smart home devices',
    content: 'This week brings some excellent tech deals across multiple categories. Whether you\'re looking for a new laptop, tablet, or smart home gadgets, there are significant savings to be found. We\'ve curated the best deals available right now, including discounts on popular devices from major manufacturers. These offers are time-limited, so now is the perfect time to upgrade your tech collection.',
    author: 'Jay Peters',
    publishedAt: new Date('2024-04-23T12:00:00'),
    link: 'https://www.theverge.com',
    read: false,
    updatedAt: new Date(),
    saved: false,
  },
  {
    id: '3',
    feedId: 'hn',
    title: 'The current state of open source AI models',
    description: 'A comprehensive look at open-source alternatives to closed AI systems',
    content: 'The landscape of open-source AI has evolved dramatically. Today, developers have access to increasingly capable models that rival closed systems from major tech companies. This shift democratizes AI development and enables organizations to build on their own infrastructure. We explore the best open-source models, their capabilities, and how they compare to commercial alternatives. The community continues to innovate rapidly, with new breakthroughs happening regularly.',
    author: 'Sam Wilson',
    publishedAt: new Date('2024-04-22T16:45:00'),
    link: 'https://news.ycombinator.com',
    read: false,
    updatedAt: new Date(),
    saved: true,
    updatedAt: new Date('2024-04-22T16:45:00'),
  },
  {
    id: '4',
    feedId: 'techcrunch',
    title: 'Startup uses AI to revolutionize supply chain management',
    description: 'New company raises $50M Series B to expand AI-powered logistics platform',
    content: 'A breakthrough in supply chain technology is changing how companies manage inventory and logistics. Using advanced AI algorithms, the platform can predict demand, optimize routes, and reduce waste across global supply chains. The funding will help the company expand into new markets and add more enterprise customers. This represents a significant shift toward AI-driven operational optimization in traditionally conservative industries.',
    author: 'Sarah Chen',
    publishedAt: new Date('2024-04-22T10:20:00'),
    link: 'https://techcrunch.com',
    read: false,
    updatedAt: new Date(),
    saved: false,
  },
  {
    id: '5',
    feedId: 'arstechnica',
    title: 'New quantum computing breakthrough achieved by researchers',
    description: 'Scientists demonstrate error correction milestone in quantum systems',
    content: 'Researchers have achieved a major milestone in quantum computing: demonstrating effective error correction at scale. This breakthrough brings us closer to practical quantum computers that can solve real-world problems. The team developed new techniques to detect and correct quantum errors, a fundamental challenge in building reliable quantum systems. This advancement could accelerate the timeline for commercial quantum computers becoming viable for enterprise applications.',
    author: 'John Timmer',
    publishedAt: new Date('2024-04-21T14:15:00'),
    link: 'https://arstechnica.com',
    read: false,
    updatedAt: new Date(),
    saved: false,
  },
  {
    id: '6',
    feedId: '9to5mac',
    title: 'macOS Sonoma 14.6 released with performance improvements',
    description: 'Apple pushes new update with bug fixes and optimization',
    content: 'Apple released macOS Sonoma 14.6 today, bringing a host of performance improvements and bug fixes. The update focuses on stability and speed, with changes under the hood that most users will notice through faster app launches and smoother multitasking. Several known issues have been resolved, and the update also brings improvements to battery life on MacBook models. Users can install the update through System Settings under Software Update.',
    author: 'Michael Steeber',
    publishedAt: new Date('2024-04-20T09:30:00'),
    link: 'https://9to5mac.com',
    read: true,
    updatedAt: new Date(),
    saved: false,
  },
  {
    id: '7',
    feedId: 'the-verge',
    title: 'Google\'s new Gemini AI model outperforms competitors',
    description: 'Latest multimodal AI model shows impressive capabilities',
    content: 'Google has unveiled its latest Gemini model, which demonstrates significant improvements over previous versions and competing systems. The model shows enhanced reasoning abilities, better understanding of complex questions, and improved performance across multiple domains. The company is making the model available through various platforms and APIs for developers to build applications with. Early benchmarks suggest this represents another major step forward in AI capabilities.',
    author: 'Chris Welch',
    publishedAt: new Date('2024-04-19T15:45:00'),
    link: 'https://www.theverge.com',
    read: false,
    updatedAt: new Date(),
    saved: false,
  },
  {
    id: '8',
    feedId: 'hn',
    title: 'Show HN: New framework for building interactive web apps',
    description: 'Minimalist framework with an innovative approach to state management',
    content: 'A developer has released a new web framework that takes a fresh approach to building interactive applications. The framework emphasizes simplicity and performance, with a novel state management system that reduces boilerplate code. Early adopters praise its intuitive API and fast performance. The framework is open-source and already has a growing community contributing plugins and extensions. It offers a compelling alternative to established frameworks for certain types of projects.',
    author: 'dev_advocate',
    publishedAt: new Date('2024-04-18T11:20:00'),
    link: 'https://news.ycombinator.com',
    read: false,
    updatedAt: new Date(),
    saved: false,
  },
  {
    id: '9',
    feedId: 'techcrunch',
    title: 'Podcast platform raises $30M to challenge Spotify',
    description: 'New entrant in audio streaming space gets major funding',
    content: 'An innovative podcast and audio streaming platform has secured $30M in Series A funding to challenge established players like Spotify and Apple Podcasts. The platform differentiates itself through better creator tools and revenue sharing models. The company plans to use the funding to expand its creator network and improve its discovery algorithms. Industry analysts see potential in the new approach to podcast distribution and monetization.',
    author: 'Emily Strauss',
    publishedAt: new Date('2024-04-17T13:00:00'),
    link: 'https://techcrunch.com',
    read: false,
    updatedAt: new Date(),
    saved: true,
    updatedAt: new Date('2024-04-22T16:45:00'),
  },
];
