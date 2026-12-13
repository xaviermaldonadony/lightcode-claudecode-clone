import { createMemoryRouter } from 'react-router';
import { ChatScreen } from '../screens/chat-screen';
import { HomeScreen } from '../screens/home-screen';
import { paths } from './paths';

export const router = createMemoryRouter([
  { path: paths.home, element: <HomeScreen /> },
  { path: paths.session, element: <ChatScreen /> },
]);
