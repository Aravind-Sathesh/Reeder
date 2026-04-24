const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const supabase = createClient(supabaseUrl, supabaseAnonKey);

const feeds = [
  {
    url: 'https://news.ycombinator.com/rss',
    title: 'Hacker News',
    site_url: 'https://news.ycombinator.com',
    favicon_url: 'https://news.ycombinator.com/y18.gif',
  },
  {
    url: 'https://www.theverge.com/rss/index.xml',
    title: 'The Verge',
    site_url: 'https://www.theverge.com',
    favicon_url: 'https://www.theverge.com/favicon.ico',
  },
  {
    url: 'https://techcrunch.com/feed/',
    title: 'TechCrunch',
    site_url: 'https://techcrunch.com',
    favicon_url: 'https://techcrunch.com/wp-content/uploads/2015/02/cropped-favicon.png',
  }
];

async function seed() {
  const { data, error } = await supabase.from('feeds').insert(feeds).select();
  if (error) {
    console.error('Error seeding feeds:', error);
  } else {
    console.log('Successfully seeded feeds:', data);
  }
}

seed();
