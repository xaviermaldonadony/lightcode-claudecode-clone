import { createMemoryRouter } from 'react-router';
import { AboutScreen } from '../screens/about-screen';
import { ChatScreen } from '../screens/chat-screen';
import { HomeScreen } from '../screens/home-screen';
import { NotFoundScreen } from '../screens/not-found-screen';
import { SettingsScreen } from '../screens/settings-screen';
import { paths } from './paths';
import { RootLayout } from './root-layout';

export const router = createMemoryRouter([
  {
    path: paths.home,
    element: <RootLayout />,
    errorElement: <NotFoundScreen />,
    children: [
      { index: true, element: <HomeScreen /> },
      { path: 'chat', element: <ChatScreen /> },
      { path: 'settings', element: <SettingsScreen /> },
      { path: 'about', element: <AboutScreen /> },
      { path: '*', element: <NotFoundScreen /> },
    ],
  },
]);
