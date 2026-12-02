import React, { useState } from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { describeBothLayouts } from './test-utils';

/**
 * Picking a species, Other included (backend docs/community/foundations.md §6.1): the shared
 * SpeciesPicker on both layouts, and Add Pet refusing an Other pet that doesn't say what it is.
 */

jest.mock('../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../i18n');
  const labels: Record<number, string> = {
    1: 'Dog',
    2: 'Cat',
    4: 'Parrot',
    8: 'Turtle',
    16: 'Fish',
    32: 'Snake',
    64: 'Other',
  };
  const value = {
    t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
    tEnum: (name: string, v: number, fallback?: string) =>
      (name === 'petSpeciesType' ? labels[v] : undefined) ?? fallback ?? String(v),
    language: 'en',
  };
  return { useLocale: () => value };
});

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ currentUser: { id: 1 }, isLoggedIn: true }),
}));
jest.mock('../context/ToastContext', () => ({
  useToast: () => ({ showError: jest.fn(), showSuccess: jest.fn(), showToast: jest.fn() }),
}));
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
  getCurrentPositionAsync: jest.fn(),
  reverseGeocodeAsync: jest.fn(),
}));
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  MediaTypeOptions: { Images: 'Images' },
}));
const mockCreatePet = jest.fn();
jest.mock('../services/pets', () => ({
  ...jest.requireActual('../services/pets'),
  createPet: (...a: unknown[]) => mockCreatePet(...a),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => false }),
  useRoute: () => ({ name: 'AddPet', key: 'k', params: undefined }),
}));

import SpeciesPicker from '../components/shared/SpeciesPicker';
import AddPetScreen from '../screens/add-pet-screen/containers/AddPetScreen';
import { PetSpecies } from '../services/pets';

/** The picker with its own state, as a form holds it. */
function Picker({ notice, detailError }: { notice?: string; detailError?: string }) {
  const [value, setValue] = useState<number | null>(null);
  const [detail, setDetail] = useState('');
  return (
    <SpeciesPicker
      value={value}
      onChange={setValue}
      detail={detail}
      onChangeDetail={setDetail}
      notice={notice}
      detailError={detailError}
    />
  );
}

beforeEach(() => jest.clearAllMocks());

describeBothLayouts('SpeciesPicker', ({ renderScreen }) => {
  it('offers Other and hides fish', () => {
    renderScreen(<Picker />);

    expect(screen.getByText('Other')).toBeTruthy();
    expect(screen.queryByText('Fish')).toBeNull();
  });

  it('marks the picked chip as selected', () => {
    // accessibilityState here; the same chip carries aria-pressed, which react-native-web reads.
    renderScreen(<Picker />);

    fireEvent.press(screen.getByText('Cat'));

    const selected = screen
      .getAllByRole('button')
      .filter((chip) => chip.props.accessibilityState?.selected === true);
    expect(selected).toHaveLength(1);
    expect(selected[0]).toHaveTextContent(/Cat/);
  });

  it('asks what the animal is only once Other is picked', () => {
    renderScreen(<Picker />);
    expect(screen.queryByLabelText('What kind of animal?')).toBeNull();

    fireEvent.press(screen.getByText('Other'));

    expect(screen.getByLabelText('What kind of animal?')).toBeTruthy();
    expect(screen.getByPlaceholderText('e.g. rabbit, guinea pig, hamster')).toBeTruthy();
  });

  it('shows a notice under the chips and the detail error', () => {
    renderScreen(<Picker notice="Protected species can't be listed." detailError="Too long" />);
    fireEvent.press(screen.getByText('Other'));

    expect(screen.getByText("Protected species can't be listed.")).toBeTruthy();
    expect(screen.getByText('Too long')).toBeTruthy();
  });
});

describeBothLayouts('Add Pet with Other', ({ renderScreen }) => {
  it("refuses to save an Other pet that doesn't say what it is", () => {
    renderScreen(<AddPetScreen />);

    fireEvent.press(screen.getByText('Other'));
    fireEvent.press(screen.getAllByRole('button').at(-1)!);

    expect(screen.getAllByText('Say what kind of animal it is.').length).toBeGreaterThan(0);
    expect(mockCreatePet).not.toHaveBeenCalled();
  });

  it('asks nothing more for a dog', () => {
    renderScreen(<AddPetScreen />);

    fireEvent.press(screen.getByText('Dog'));

    expect(screen.queryByLabelText('What kind of animal?')).toBeNull();
    expect(PetSpecies.Dog).toBe(1);
  });
});
