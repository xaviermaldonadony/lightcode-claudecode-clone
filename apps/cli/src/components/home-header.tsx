export function HomeHeader() {
  return (
    // Two fonts so each word has its own color; the gap is wider than the letter spacing, so they read as two words.
    <box flexDirection='row' justifyContent='center' alignItems='flex-end' gap={3}>
      <ascii-font font='tiny' text='Light' color='#808080' />
      <ascii-font font='tiny' text='Code' color='#ffffff' />
    </box>
  );
}
