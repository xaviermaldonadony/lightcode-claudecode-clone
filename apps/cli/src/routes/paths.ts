// Paths with params (":id") are built with generatePath(paths.x, { id }), never by hand.
export const paths = {
  home: '/',
  session: '/sessions/:id',
} as const;
