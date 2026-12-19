import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_NAVIGATION_ITEMS,
  addNavItemToTree,
  getVisibleNavigationItems,
  moveNavItem,
  reorderNavSiblings,
  resolveNavigationUrlToRoute,
  sanitizeNavigationUrl,
  validateAndNormalizeNavigationTree,
} from './navigation';

test('default navigation matches AVEZQARIO 5 main items and 8 Pages submenu links', () => {
  assert.equal(DEFAULT_NAVIGATION_ITEMS.length, 5);
  assert.deepEqual(
    DEFAULT_NAVIGATION_ITEMS.map((i) => i.title),
    ['Home', 'Shop', 'Blogs', 'Collection', 'Pages'],
  );
  const pages = DEFAULT_NAVIGATION_ITEMS.find((i) => i.title === 'Pages');
  assert.ok(pages);
  assert.deepEqual(
    pages.children.map((c) => c.title),
    [
      'About',
      'Contact',
      'FAQ',
      'Privacy Policy',
      'Refund Policy',
      'Store Location',
      'Shipping & Return',
      'Terms & Conditions',
    ],
  );
});

test('sanitizeNavigationUrl allows safe internal and https URLs and blocks javascript/data URIs', () => {
  assert.equal(sanitizeNavigationUrl('/about').valid, true);
  assert.equal(sanitizeNavigationUrl('https://instagram.com/avezqario').valid, true);
  assert.equal(sanitizeNavigationUrl('javascript:alert(1)').valid, false);
  assert.equal(sanitizeNavigationUrl('data:text/html,<script>').valid, false);
  assert.equal(sanitizeNavigationUrl('//evil.com').valid, false);
  assert.equal(sanitizeNavigationUrl('').valid, false);
});

test('validateAndNormalizeNavigationTree accepts default tree and rejects duplicate IDs or excessive depth', () => {
  const okRes = validateAndNormalizeNavigationTree(DEFAULT_NAVIGATION_ITEMS);
  assert.equal(okRes.valid, true);
  assert.equal(okRes.errors.length, 0);
  assert.equal(okRes.totalCount, 13);

  const dupRes = validateAndNormalizeNavigationTree([
    DEFAULT_NAVIGATION_ITEMS[0],
    DEFAULT_NAVIGATION_ITEMS[0],
  ]);
  assert.equal(dupRes.valid, false);
  assert.ok(dupRes.errors.some((e) => e.includes('duplicate menu ID')));

  const deepTree = [
    {
      id: 'd1',
      title: 'L1',
      url: '/l1',
      children: [
        {
          id: 'd2',
          title: 'L2',
          url: '/l2',
          children: [
            {
              id: 'd3',
              title: 'L3',
              url: '/l3',
              children: [
                {
                  id: 'd4',
                  title: 'L4',
                  url: '/l4',
                  children: [{ id: 'd5', title: 'L5', url: '/l5', children: [] }],
                },
              ],
            },
          ],
        },
      ],
    },
  ];
  const deepRes = validateAndNormalizeNavigationTree(deepTree);
  assert.equal(deepRes.valid, false);
  assert.ok(deepRes.errors.some((e) => e.includes('maximum nesting depth')));
});

test('moveNavItem prevents cycles and supports moving submenu items across parents', () => {
  const cycleAttempt = moveNavItem(DEFAULT_NAVIGATION_ITEMS, 'nav-pages', 'nav-pages-about');
  assert.equal(cycleAttempt.ok, false);

  const moved = moveNavItem(DEFAULT_NAVIGATION_ITEMS, 'nav-pages-faq', 'nav-collection', 0);
  assert.equal(moved.ok, true);
  const collection = moved.items.find((i) => i.id === 'nav-collection');
  const pages = moved.items.find((i) => i.id === 'nav-pages');
  assert.equal(collection?.children.length, 1);
  assert.equal(collection?.children[0].id, 'nav-pages-faq');
  assert.equal(pages?.children.length, 7);
});

test('reorderNavSiblings, addNavItemToTree, and getVisibleNavigationItems work deterministically', () => {
  const reordered = reorderNavSiblings(DEFAULT_NAVIGATION_ITEMS, 'nav-shop', 'down');
  assert.deepEqual(
    reordered.map((i) => i.id),
    ['nav-home', 'nav-blogs', 'nav-shop', 'nav-collection', 'nav-pages'],
  );

  const added = addNavItemToTree(reordered, 'nav-blogs', {
    id: 'nav-blog-lookbook',
    title: 'Drop 01 Journal',
    url: '/blogs',
    linkType: 'blog',
    target: '_self',
    enabled: false,
    sortOrder: 0,
    children: [],
  });
  const visible = getVisibleNavigationItems(added);
  const blogs = visible.find((i) => i.id === 'nav-blogs');
  assert.equal(blogs?.children.length, 0);
});

test('resolveNavigationUrlToRoute maps storefront pages, collections, blogs, and external URLs', () => {
  assert.deepEqual(resolveNavigationUrlToRoute('/contact'), {
    external: false,
    view: 'contact',
    path: '/contact',
  });
  assert.deepEqual(resolveNavigationUrlToRoute('/collections/hoodies'), {
    external: false,
    view: 'collections',
    categorySlug: 'hoodies',
    path: '/collections/hoodies',
  });
  assert.deepEqual(resolveNavigationUrlToRoute('https://instagram.com/avezqario'), {
    external: true,
    href: 'https://instagram.com/avezqario',
  });
});
