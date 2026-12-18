import React, { useState } from 'react';
import { Text, TextInput } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  NavigationContainer,
  StackActions,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

/**
 * T23: a form with unsaved changes asks before it is left, on a real navigator, because what is
 * being checked is that Back really is stopped (a mocked navigation would only show a call).
 */

const mockShowAlert = jest.fn();
jest.mock('../services/alert', () => ({
  showAlert: (...args: unknown[]) => mockShowAlert(...args),
}));

jest.mock('../context/LocaleContext', () => {
  const value = { t: (key: string) => key, language: 'en' };
  return { useLocale: () => value };
});

import { useFormBaseline, useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';

const Stack = createNativeStackNavigator();
const nav = createNavigationContainerRef<any>();

/** The buttons of the last dialog, by label. */
const lastDialogButton = (label: string) => {
  const buttons = mockShowAlert.mock.calls.at(-1)![2] as { text: string; onPress?: () => void }[];
  return buttons.find((b) => b.text === label)!;
};

function Form({ onSaved }: { onSaved?: 'release' | 'markClean' }) {
  const [name, setName] = useState('');
  const { dirty, markClean } = useFormBaseline({ name });
  const { release } = useUnsavedChangesGuard(dirty);
  return (
    <>
      <Text>{dirty ? 'dirty' : 'clean'}</Text>
      <TextInput testID="name" value={name} onChangeText={setName} />
      <Text
        onPress={() => {
          if (onSaved === 'release') {
            release();
            nav.goBack();
          } else markClean();
        }}>
        save
      </Text>
    </>
  );
}

function StepForm() {
  const [step, setStep] = useState(2);
  useUnsavedChangesGuard(false, { previousStep: step > 1 ? () => setStep(step - 1) : null });
  return <Text>{`step ${step}`}</Text>;
}

function Home() {
  return <Text>home</Text>;
}

const renderStack = (form: React.ComponentType<any>) =>
  render(
    <NavigationContainer ref={nav}>
      <Stack.Navigator initialRouteName="Form">
        <Stack.Screen name="Home" component={Home} />
        <Stack.Screen name="Form" component={form} />
      </Stack.Navigator>
    </NavigationContainer>
  );

/** A stack of Home, then the form on top, so Back has somewhere to go. */
const openForm = (form: React.ComponentType<any>) => {
  renderStack(form);
  act(() => nav.reset({ index: 1, routes: [{ name: 'Home' }, { name: 'Form' }] }));
};

describe('useUnsavedChangesGuard', () => {
  beforeEach(() => mockShowAlert.mockClear());

  it('lets an untouched form go without asking', () => {
    openForm(() => <Form />);
    act(() => nav.goBack());
    expect(mockShowAlert).not.toHaveBeenCalled();
    expect(nav.getCurrentRoute()?.name).toBe('Home');
  });

  it('asks before an edited form is left, and stays on Keep editing', () => {
    openForm(() => <Form />);
    fireEvent.changeText(screen.getByTestId('name'), 'Rex');
    expect(screen.getByText('dirty')).toBeTruthy();

    act(() => nav.goBack());
    expect(nav.getCurrentRoute()?.name).toBe('Form');
    expect(mockShowAlert).toHaveBeenCalledWith(
      'common.unsavedTitle',
      'common.unsavedMessage',
      expect.any(Array)
    );

    act(() => lastDialogButton('common.keepEditing').onPress?.());
    expect(nav.getCurrentRoute()?.name).toBe('Form');
  });

  it('leaves on Discard', () => {
    openForm(() => <Form />);
    fireEvent.changeText(screen.getByTestId('name'), 'Rex');
    act(() => nav.goBack());
    act(() => lastDialogButton('common.discard').onPress?.());
    expect(nav.getCurrentRoute()?.name).toBe('Home');
  });

  it('asks for any way out that removes the form, not only Back', () => {
    openForm(() => <Form />);
    fireEvent.changeText(screen.getByTestId('name'), 'Rex');
    // A link to a screen below it (the sidebar, a tab), and a reset (a finished flow elsewhere).
    act(() => nav.dispatch(StackActions.popTo('Home')));
    act(() => nav.reset({ index: 0, routes: [{ name: 'Home' }] }));
    expect(nav.getCurrentRoute()?.name).toBe('Form');
    expect(mockShowAlert).toHaveBeenCalledTimes(2);
  });

  it('a released form leaves after its save without asking', () => {
    openForm(() => <Form onSaved="release" />);
    fireEvent.changeText(screen.getByTestId('name'), 'Rex');
    fireEvent.press(screen.getByText('save'));
    expect(mockShowAlert).not.toHaveBeenCalled();
    expect(nav.getCurrentRoute()?.name).toBe('Home');
  });

  it('a form marked clean after its save is clean until the next edit', () => {
    openForm(() => <Form onSaved="markClean" />);
    fireEvent.changeText(screen.getByTestId('name'), 'Rex');
    fireEvent.press(screen.getByText('save'));
    expect(screen.getByText('clean')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('name'), 'Rexy');
    expect(screen.getByText('dirty')).toBeTruthy();
  });

  it('Back on a later step goes to the step before, then leaves from the first', () => {
    openForm(StepForm);
    act(() => nav.goBack());
    expect(screen.getByText('step 1')).toBeTruthy();
    expect(nav.getCurrentRoute()?.name).toBe('Form');

    act(() => nav.goBack());
    expect(nav.getCurrentRoute()?.name).toBe('Home');
    expect(mockShowAlert).not.toHaveBeenCalled();
  });
});
