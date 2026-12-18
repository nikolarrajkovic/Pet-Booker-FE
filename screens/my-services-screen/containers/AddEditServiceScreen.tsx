import { parseAmount } from '../../../services/amount';
import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Switch,
  Modal,
  Image,
  ActivityIndicator,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { useFormChain } from '../../../hooks/useFormChain';
import { useFormBaseline, useUnsavedChangesGuard } from '../../../hooks/useUnsavedChangesGuard';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { useLocale } from '../../../context/LocaleContext';
import TimePicker, { formatTime24 } from '../../../components/shared/TimePicker';
import SelectMenu from '../../../components/shared/SelectMenu';
import AnchoredPopover, {
  anchorOf,
  type PopoverAnchor,
} from '../../../components/shared/AnchoredPopover';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import FormCard from '../../../components/shared/FormCard';
import CurrencyInput from '../../../components/shared/CurrencyInput';
import MapAddressPicker from '../../../components/shared/MapAddressPicker';
import LocationCard from '../../../components/shared/LocationCard';
import { areaName, servicePlace, serviceLocationRole } from '../../../services/place-map';
import { useLocation } from '../../../hooks/useLocation';
import { addressLabel, addressWithDetails } from '../../../services/geocoding';
import {
  getServiceProvider,
  providerAddress,
  type AddressDto,
  type ServiceProviderDto,
} from '../../../services/service-providers';
import { useEnums } from '../../../context/EnumsContext';
import { PetSpecies, isOfferedSpecies } from '../../../services/pets';
import {
  PricingUnit,
  createService,
  updateService,
  deleteService,
  ServiceDto,
  serviceCurrency,
} from '../../../services/services';
import { getErrorMessage } from '../../../services/http';
import { ServiceProviderType, providerTypeValue } from '../../../services/service-providers';
import {
  AdditionalServiceChargeType,
  AdditionalServiceKind,
  addonLabel,
  isTransportKind,
  kindFitsType,
  kindsForType,
  offeredKindsMask,
} from '../../../services/service-addons';
import { clearServiceSchedules } from '../../../services/service-schedules';
import { useEscapeToClose } from '../../../hooks/useEscapeToClose';
import { showAlert } from '../../../services/alert';
import {
  hasDurationTiers,
  serviceDtoToUi,
  uiToServiceDto,
  buildServicePhotos,
  ServiceImageInput,
  AdditionalServiceEntry,
  newAdditionalServiceEntry,
  entryToAdditionalService,
  additionalServiceTitle,
  resolveServiceAddressForSave,
  DURATION_OPTION_LABELS,
  PricingTier,
  isOvernightHours,
  depositOf,
  type ServiceDeposit,
  AcceptedPayments,
  ServiceVenue,
  defaultVenueFor,
  visitMinutesOf,
} from '../serviceModel';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResponsive } from '../../../hooks/useResponsive';

// serviceProviderType enum `displayName`s — the selected label maps back to a
// real numeric `type` on save via providerTypeValue().
const SERVICE_TYPES = ['Sitter', 'Walker', 'Boarder', 'Pet Hotel', 'Groomer', 'Transporter'];

// Duration labels come from the shared label<->minutes map in serviceModel so
// every pick persists as a real ServicePricingOption duration.
const DURATION_OPTIONS = DURATION_OPTION_LABELS;

// The editor row shape is shared with the mapping layer (serviceModel) — there's no local
// variant any more, because the extras are an open-ended list the provider names themselves
// rather than three fixed rows with a hardcoded catalog behind them.

interface WorkingHours {
  [day: string]: {
    enabled: boolean;
    startTime: string;
    endTime: string;
    /** A second window the same day (a split day). */
    second?: { startTime: string; endTime: string } | null;
  };
}

interface ExistingService {
  id: string;
  type: string;
  name: string;
  description: string;
  pricingTiers: PricingTier[];
  maxConcurrentBookings?: number;
  additionalServices: AdditionalServiceEntry[];
  workingHours: WorkingHours;
  images?: string[];
  selectedImageIndex?: number;
}

type AddEditServiceParams = {
  mode?: 'add' | 'edit';
  serviceDto?: ServiceDto; // present in edit mode (the real record)
  serviceProviderId?: number; // the partner's provider id
};

// A partner's first service starts on weekdays 9–17 (app review G13): every day off meant the
// first save always failed on "no working hours". Later services start blank, as before.
const FIRST_SERVICE_HOURS: WorkingHours = {
  Monday: { enabled: true, startTime: '09:00', endTime: '17:00' },
  Tuesday: { enabled: true, startTime: '09:00', endTime: '17:00' },
  Wednesday: { enabled: true, startTime: '09:00', endTime: '17:00' },
  Thursday: { enabled: true, startTime: '09:00', endTime: '17:00' },
  Friday: { enabled: true, startTime: '09:00', endTime: '17:00' },
  Saturday: { enabled: false, startTime: '09:00', endTime: '17:00' },
  Sunday: { enabled: false, startTime: '09:00', endTime: '17:00' },
};

const DEFAULT_WORKING_HOURS: WorkingHours = {
  Monday: { enabled: false, startTime: '09:00', endTime: '17:00' },
  Tuesday: { enabled: false, startTime: '09:00', endTime: '17:00' },
  Wednesday: { enabled: false, startTime: '09:00', endTime: '17:00' },
  Thursday: { enabled: false, startTime: '09:00', endTime: '17:00' },
  Friday: { enabled: false, startTime: '09:00', endTime: '17:00' },
  Saturday: { enabled: false, startTime: '09:00', endTime: '17:00' },
  Sunday: { enabled: false, startTime: '09:00', endTime: '17:00' },
};

// Whatever the service already offers, in its own order. A new service starts with no extras —
// the provider adds them. (Previously this seeded three fixed rows from a catalog.)
/**
 * A required field's label without its trailing "*", for a field's accessible name: a screen reader
 * reads the asterisk out as "star".
 */
function withoutAsterisk(label: string): string {
  return label.replace(/\s*\*$/, '');
}

function getInitialAdditionalServices(existing?: ExistingService): AdditionalServiceEntry[] {
  return (existing?.additionalServices ?? []).map((s) => ({ ...s }));
}

export default function AddEditServiceScreen() {
  const gutter = usePageGutter();
  const { isWebLayout } = useResponsive();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<{ params: AddEditServiceParams }, 'params'>>();
  const params = route.params;
  const isEdit = params?.mode === 'edit';
  const { currentUser } = useAuth();
  // Prefill the form from the real service record (edit mode)
  const existingService: ExistingService | undefined = params?.serviceDto
    ? serviceDtoToUi(params.serviceDto)
    : undefined;
  // Amounts entered here are in the service's own currency (server-assigned from the
  // provider). A brand-new service has none yet, so the price fields fall back to the
  // partner's display preference.
  const currencyCode = serviceCurrency(params?.serviceDto);

  const {
    isDarkMode,
    cardBg,
    textColor,
    subtextColor,
    inputBg,
    inputText,
    borderColor,
    placeholderColor,
    linkText,
  } = useThemeColors();

  const { showError } = useToast();
  const { t, tEnum } = useLocale();
  const { enums } = useEnums();

  // English data-key labels → localized display strings (the state keeps the
  // English key so it round-trips to the numeric enum / catalog on save).
  const typeLabel = (label: string) => {
    const v = providerTypeValue(label);
    return v != null ? tEnum('serviceProviderType', v, label) : label;
  };

  // Provider id comes from the nav param, falling back to /auth/me (0 → none).
  const serviceProviderId = params?.serviceProviderId ?? (currentUser?.serviceProviderId || null);
  const [isSaving, setIsSaving] = useState(false);

  const [serviceType, setServiceType] = useState(existingService?.type || '');
  // The kinds of extra this type of service offers, as the API publishes them (/enums).
  const offeredKinds = offeredKindsMask(enums?.serviceProviderType, providerTypeValue(serviceType));
  const [showServiceTypeModal, setShowServiceTypeModal] = useState(false);
  const [showDurationModal, setShowDurationModal] = useState(false);
  // The extra whose "Type of extra" menu is open.
  const [kindMenuIndex, setKindMenuIndex] = useState<number | null>(null);
  const [durationModalIndex, setDurationModalIndex] = useState(0);
  // The field a picker opened from: on the web design its list opens under it.
  const [pickerAnchor, setPickerAnchor] = useState<PopoverAnchor>(null);
  const [serviceName, setServiceName] = useState(existingService?.name || '');
  const [description, setDescription] = useState(existingService?.description || '');
  const [serviceImages, setServiceImages] = useState<ServiceImageInput[]>(
    (existingService?.images || []).map((uri) => ({ uri }))
  );
  const [mainImageIndex, setMainImageIndex] = useState(existingService?.selectedImageIndex ?? 0);
  const [pricingTiers, setPricingTiers] = useState<PricingTier[]>(
    existingService?.pricingTiers || [{ duration: '', price: '' }]
  );
  // What a single, duration-less price is per: a visit, an hour, a day or a night. Customers then
  // choose how long when they book and pay it for each unit (feedback 2026-10-21).
  const [pricingUnit, setPricingUnit] = useState<number>(
    params?.serviceDto?.pricing?.unit ?? PricingUnit.PerVisit
  );
  const pricesByUnit = !hasDurationTiers(pricingTiers);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [timePickerDay, setTimePickerDay] = useState<string | null>(null);
  // 'start2' / 'end2' are the day's second window.
  const [timePickerType, setTimePickerType] = useState<'start' | 'end' | 'start2' | 'end2'>(
    'start'
  );
  const [selectedTime, setSelectedTime] = useState(new Date());
  const [maxPetCapacity, setMaxPetCapacity] = useState(
    existingService?.maxConcurrentBookings != null
      ? String(existingService.maxConcurrentBookings)
      : '1'
  );
  const [additionalServices, setAdditionalServices] = useState<AdditionalServiceEntry[]>(
    getInitialAdditionalServices(existingService)
  );

  // ── Settings the API has always had and this form never set (app review 2026-11-13) ──────
  // Whether the service takes bookings; off pauses it.
  const [isActive, setIsActive] = useState<boolean>(params?.serviceDto?.isActive ?? true);
  // The pet weights it takes, kg; empty leaves that side open.
  const [minWeightKg, setMinWeightKg] = useState(
    params?.serviceDto?.details?.minWeightKg != null
      ? String(params.serviceDto.details.minWeightKg)
      : ''
  );
  const [maxWeightKg, setMaxWeightKg] = useState(
    params?.serviceDto?.details?.maxWeightKg != null
      ? String(params.serviceDto.details.maxWeightKg)
      : ''
  );
  const weightOf = (text: string) => {
    const n = parseAmount(text);
    return n != null && n >= 0 ? n : null;
  };
  const weightsInvalid =
    weightOf(minWeightKg) != null &&
    weightOf(maxWeightKg) != null &&
    (weightOf(maxWeightKg) as number) < (weightOf(minWeightKg) as number);
  // Hours of notice a booking needs; 0 = none.
  const [noticeHours, setNoticeHours] = useState<number>(
    params?.serviceDto?.details?.leadTimeHours ?? 0
  );
  // The usual choices, plus whatever the service already has when it is none of them.
  const noticeOptions = [0, 1, 2, 4, 12, 24, 48];
  if (!noticeOptions.includes(noticeHours)) noticeOptions.push(noticeHours);
  const noticeLabel = (h: number) =>
    h === 0
      ? t('addEditService.noticeNone')
      : h === 24
        ? t('addEditService.noticeDay')
        : h > 24 && h % 24 === 0
          ? t('addEditService.noticeDays', { d: h / 24 })
          : t('addEditService.noticeHours', { h });
  // The deposit: none, a share of the bill, or a fixed amount.
  const initialDeposit = depositOf(params?.serviceDto?.pricing);
  const [depositKind, setDepositKind] = useState<ServiceDeposit['kind']>(initialDeposit.kind);
  const [depositValue, setDepositValue] = useState(
    initialDeposit.kind === 'none' ? '' : String(initialDeposit.value)
  );
  const depositNumber = parseAmount(depositValue) ?? NaN;
  // Live location, for the two kinds of service that move.
  const [supportsLiveTracking, setSupportsLiveTracking] = useState<boolean>(
    params?.serviceDto?.details?.supportsLiveTracking ?? false
  );
  const selectedType = providerTypeValue(serviceType);
  const canTrack =
    selectedType === ServiceProviderType.Walker || selectedType === ServiceProviderType.Transporter;
  // ── The flow gaps of the same review (2026-11-18) ──────────────────────────────────────────
  // Which ways of paying it takes: card, cash or both (cash skips the deposit).
  const [acceptedPayments, setAcceptedPayments] = useState<number>(
    params?.serviceDto?.details?.acceptedPayments || AcceptedPayments.All
  );
  // Where it takes place; a new service starts from its type's usual place.
  const [venue, setVenue] = useState<number | null>(params?.serviceDto?.details?.venue ?? null);
  const effectiveVenue = venue ?? defaultVenueFor(selectedType ?? 0);
  // How long one visit lasts, for a per-visit price with no duration tiers; null: not stated.
  const [visitMinutes, setVisitMinutes] = useState<number | null>(
    visitMinutesOf(params?.serviceDto?.details)
  );
  const visitOptions = [30, 45, 60, 90, 120, 180];
  if (visitMinutes != null && !visitOptions.includes(visitMinutes)) visitOptions.push(visitMinutes);
  const isPerVisit = pricesByUnit && pricingUnit === PricingUnit.PerVisit;
  const lengthLabel = (m: number) =>
    m % 60 === 0
      ? t('durations.nHours', { n: m / 60 })
      : m > 60
        ? `${t('durations.nHours', { n: Math.floor(m / 60) })} ${t('durations.nMin', { n: m % 60 })}`
        : t('durations.nMin', { n: m });
  // One row of choice chips, the look every choice on this form has.
  const choiceChips = <V extends number | null>(
    options: readonly (readonly [V, string])[],
    current: V,
    onPick: (value: V) => void
  ) => (
    <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-2">
      {options.map(([value, label]) => {
        const active = current === value;
        return (
          <TouchableOpacity
            key={String(value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            aria-checked={active}
            onPress={() => onPick(value)}
            className={`rounded-full border px-4 py-2 ${
              active
                ? `border-brand-500 ${isDarkMode ? 'bg-[#243447]' : 'bg-brand-50'}`
                : `${isDarkMode ? 'border-gray-700' : 'border-gray-300'} ${inputBg}`
            }`}>
            <Text className={`text-sm ${active ? `font-semibold ${linkText}` : subtextColor}`}>
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
  const [workingHours, setWorkingHours] = useState<WorkingHours>(
    existingService?.workingHours || DEFAULT_WORKING_HOURS
  );
  // Set when a save was refused for having no working hours; cleared once a day is switched on.
  const [showHoursError, setShowHoursError] = useState(false);

  // Which pets this service takes (PetSpeciesType FLAGS). Declared per service rather than once
  // for the business, so dog and cat boarding can be two services at two prices. A new service
  // starts with none picked: the partner has to say, and the API refuses "none".
  const [acceptedSpecies, setAcceptedSpecies] = useState<number>(
    params?.serviceDto?.details?.acceptedSpecies ?? 0
  );
  const [showSpeciesError, setShowSpeciesError] = useState(false);
  const speciesOptions = (enums?.petSpeciesType ?? []).filter(
    (e) => e.value > 0 && e.value !== PetSpecies.All && isOfferedSpecies(e.value)
  );
  const toggleSpecies = (flag: number) => setAcceptedSpecies((cur) => cur ^ flag);
  const speciesMissing = showSpeciesError && acceptedSpecies === 0;

  // Service location. A service without its own address is where its provider is (their business
  // address, else their account address - the server's effectiveAddress), so the form only holds
  // an override: a newly picked address, or "use my business location" to drop the saved one.
  const location = useLocation();
  const [pickedAddress, setPickedAddress] = useState<AddressDto | null>(null);
  const [useProviderLocation, setUseProviderLocation] = useState(false);
  const [showAddressPicker, setShowAddressPicker] = useState(false);
  // Where the provider is, shown when the service has no address of its own. Fail-soft: without
  // it the field just reads "pick on the map".
  const [providerLocation, setProviderLocation] = useState<AddressDto | null>(
    params?.serviceDto?.isAddressInherited ? (params.serviceDto.effectiveAddress ?? null) : null
  );
  const ownAddress =
    pickedAddress ?? (useProviderLocation ? null : (params?.serviceDto?.address ?? null));
  const currentAddress = ownAddress ?? providerLocation;
  const locationInherited = !ownAddress && !!providerLocation;

  // The partner: where they are, which kinds of service they offer, and whether this is their
  // first service (the first-setup help below applies only then).
  const [provider, setProvider] = useState<ServiceProviderDto | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (serviceProviderId == null) return;
    getServiceProvider(serviceProviderId)
      .then((sp) => {
        if (cancelled) return;
        setProvider(sp);
        setProviderLocation(providerAddress(sp));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [serviceProviderId]);

  // What a customer will see of this service's location, by the rule the service page uses
  // (services/place-map.ts): a map where the pet goes to the place, one line for a service that
  // comes to the customer.
  const previewService = {
    id: params?.serviceDto?.id,
    type: selectedType,
    details: { venue: effectiveVenue },
    address: ownAddress,
    isAddressInherited: !ownAddress,
    effectiveAddress: currentAddress,
  } as ServiceDto;
  const customerPlace = currentAddress ? servicePlace(previewService, provider) : null;
  const customerSeesMap = serviceLocationRole(previewService) === 'place';

  // Leaving asks while an edit isn't saved (review 2026-12-16, T23): this is the longest form in
  // the app, and Back dropped all of it.
  const { dirty, markClean } = useFormBaseline({
    serviceType,
    serviceName,
    description,
    serviceImages,
    mainImageIndex,
    pricingTiers,
    pricingUnit,
    maxPetCapacity,
    additionalServices,
    isActive,
    minWeightKg,
    maxWeightKg,
    noticeHours,
    depositKind,
    depositValue,
    supportsLiveTracking,
    acceptedPayments,
    venue,
    visitMinutes,
    workingHours,
    acceptedSpecies,
    pickedAddress,
    useProviderLocation,
  });
  const { release } = useUnsavedChangesGuard(dirty);
  const dirtyRef = useRef(dirty);
  useEffect(() => {
    dirtyRef.current = dirty;
  });

  const isFirstService = !isEdit && provider?.serviceCount === 0;
  // Weekday hours for the first service, unless the partner has already set some.
  useEffect(() => {
    if (!isFirstService) return;
    setWorkingHours((cur) =>
      Object.values(cur).some((d) => d.enabled) ? cur : FIRST_SERVICE_HOURS
    );
    // The suggested hours are where the form starts, not an edit of the partner's.
    if (!dirtyRef.current) markClean();
  }, [isFirstService, markClean]);

  // Only the kinds the partner offers (G13), plus the service's own when editing one saved
  // before they narrowed the list. Every kind until the provider has loaded.
  const offeredTypes = provider?.offeredTypes?.length
    ? provider.offeredTypes
    : provider
      ? [provider.type]
      : null;
  const typeOptions = SERVICE_TYPES.filter((label) => {
    if (!offeredTypes) return true;
    const value = providerTypeValue(label);
    return (value != null && offeredTypes.includes(value)) || label === existingService?.type;
  });

  const addAdditionalService = () =>
    setAdditionalServices((prev) => [...prev, newAdditionalServiceEntry()]);

  // Dropping a row deletes the extra from the service on save. Bookings that already bought it
  // keep their bill line — the server froze the name and amount on it — so this is safe.
  const removeAdditionalService = (index: number) =>
    setAdditionalServices((prev) => prev.filter((_, i) => i !== index));

  const patchAdditionalService = (index: number, patch: Partial<AdditionalServiceEntry>) =>
    setAdditionalServices((prev) =>
      prev.map((entry, i) => (i === index ? { ...entry, ...patch } : entry))
    );

  const updateAdditionalServiceField = (
    index: number,
    field: 'price' | 'baseFee' | 'perKmFee' | 'freeDistanceKm' | 'maxDistanceKm',
    value: string
  ) => patchAdditionalService(index, { [field]: value } as Partial<AdditionalServiceEntry>);

  /** The kind as every customer reads it (or, before one is chosen, the prompt to choose). */
  const extraTitle = (entry: AdditionalServiceEntry): string =>
    additionalServiceTitle(t, tEnum, entry);

  /**
   * Switching how an extra bills clears the other mode's price fields. The API validates that
   * chargeType and the price fields agree, so leaving a stale `distancePrice` on a now-flat extra
   * would be a 422 on save.
   */
  const setChargeType = (index: number, chargeType: number) =>
    patchAdditionalService(
      index,
      chargeType === AdditionalServiceChargeType.PerDistance
        ? { chargeType, price: '' }
        : { chargeType, baseFee: '', perKmFee: '', freeDistanceKm: '', maxDistanceKm: '' }
    );

  /**
   * Choosing what an extra is. Only a journey (pickup, drop-off, pet taxi) can be priced by
   * distance, so any other kind goes back to a flat fee.
   */
  const setKind = (index: number, kind: number) =>
    patchAdditionalService(index, {
      kind,
      ...(isTransportKind(kind) ||
      additionalServices[index].chargeType === AdditionalServiceChargeType.Flat
        ? {}
        : {
            chargeType: AdditionalServiceChargeType.Flat,
            baseFee: '',
            perKmFee: '',
            freeDistanceKm: '',
            maxDistanceKm: '',
          }),
    });

  /** The trip a per-distance extra is billed on, which its kind decides. */
  const tripHint = (kind: number): string =>
    kind === AdditionalServiceKind.Pickup
      ? t('addEditService.tripPickup')
      : kind === AdditionalServiceKind.DropOff
        ? t('addEditService.tripDropOff')
        : t('addEditService.tripRoundTrip');

  const toggleWorkingDay = (day: string) => {
    // Just flip the day on/off. Times are set by tapping the Start/End time
    // fields (openTimePicker) — don't auto-pop the time picker on toggle.
    setWorkingHours((prev) => ({
      ...prev,
      [day]: { ...prev[day], enabled: !prev[day].enabled },
    }));
  };

  // One tap for late hours (feedback 2026-10-18): an end before the start runs into the next
  // morning, which the time picker alone never suggested. Applied to the days switched on, or to
  // every day when none is yet.
  const applyLatePreset = (kind: 'late' | 'overnight') =>
    setWorkingHours((prev) => {
      const anyOn = Object.values(prev).some((d) => d.enabled);
      return Object.fromEntries(
        Object.entries(prev).map(([day, h]) => {
          if (anyOn && !h.enabled) return [day, h];
          return [
            day,
            // A preset is the whole day's hours: a second window would only collide with it.
            kind === 'late'
              ? { enabled: true, startTime: h.startTime, endTime: '02:00', second: null }
              : { enabled: true, startTime: '20:00', endTime: '08:00', second: null },
          ];
        })
      );
    });

  const openTimePicker = (
    day: string,
    type: 'start' | 'end' | 'start2' | 'end2',
    anchor: PopoverAnchor = null
  ) => {
    setPickerAnchor(anchor);
    setTimePickerDay(day);
    setTimePickerType(type);
    const h = workingHours[day];
    const timeStr =
      type === 'start'
        ? h.startTime
        : type === 'end'
          ? h.endTime
          : type === 'start2'
            ? (h.second?.startTime ?? '19:00')
            : (h.second?.endTime ?? '22:00');
    const [hours, minutesPart] = timeStr.split(':');
    const [minutes, period] = minutesPart.split(' ');
    // 24h "HH:mm" by default; legacy "h:mm AM/PM" still tolerated.
    const hour24 =
      period === 'PM' && hours !== '12'
        ? parseInt(hours) + 12
        : period === 'AM' && hours === '12'
          ? 0
          : parseInt(hours);
    const date = new Date();
    if (hour24 >= 24) {
      date.setHours(23, 59, 59, 0); // 24:00 end-of-day sentinel (see TimePicker)
    } else {
      date.setHours(hour24, parseInt(minutes), 0, 0);
    }
    setSelectedTime(date);
    setShowTimePicker(true);
  };

  const handleTimeChange = (date: Date) => {
    if (!timePickerDay) return;
    // 24-hour display, e.g. "08:00" / "18:00" / "24:00".
    const formattedTime = formatTime24(date);

    setWorkingHours((prev) => {
      const day = prev[timePickerDay];
      if (timePickerType === 'start2' || timePickerType === 'end2') {
        const second = day.second ?? { startTime: '19:00', endTime: '22:00' };
        return {
          ...prev,
          [timePickerDay]: {
            ...day,
            second: {
              ...second,
              [timePickerType === 'start2' ? 'startTime' : 'endTime']: formattedTime,
            },
          },
        };
      }
      return {
        ...prev,
        [timePickerDay]: {
          ...day,
          [timePickerType === 'start' ? 'startTime' : 'endTime']: formattedTime,
        },
      };
    });
  };

  /**
   * A split day (feedback 2026-10-21): a second window, by default after a break once the first one
   * ends — 16:00–20:00 after a morning, 19:00–22:00 after a day — or an early morning before late
   * hours. The partner adjusts it; overlapping windows are refused on save.
   */
  const setSecondWindow = (day: string, on: boolean) =>
    setWorkingHours((prev) => {
      const h = prev[day];
      const [eh] = h.endTime.split(':').map((n) => parseInt(n, 10) || 0);
      const late = isOvernightHours(h.startTime, h.endTime) || eh > 18;
      const second = late
        ? { startTime: '07:00', endTime: '09:00' }
        : eh <= 13
          ? { startTime: '16:00', endTime: '20:00' }
          : { startTime: '19:00', endTime: '22:00' };
      return { ...prev, [day]: { ...h, second: on ? second : null } };
    });

  const addPricingTier = () => {
    setPricingTiers([...pricingTiers, { duration: '', price: '' }]);
  };

  const removePricingTier = (index: number) => {
    if (pricingTiers.length > 1) {
      setPricingTiers(pricingTiers.filter((_, i) => i !== index));
    }
  };

  const updatePricingTier = (index: number, field: 'duration' | 'price', value: string) => {
    const updated = [...pricingTiers];
    updated[index][field] = value;
    setPricingTiers(updated);
  };

  const removeImage = (index: number) => {
    setServiceImages((prev) => prev.filter((_, i) => i !== index));
    setMainImageIndex((cur) => (index === cur ? 0 : index < cur ? cur - 1 : cur));
  };

  const handleAddPhoto = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (status !== 'granted') {
      showAlert(t('account.permissionNeededTitle'), t('addEditService.permissionPhotoMsg'));
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
      base64: true,
    });

    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      const uri = asset.base64
        ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`
        : asset.uri;
      setServiceImages((prev) => [...prev, { uri, fileName: asset.fileName ?? undefined }]);
    }
  };

  const handlePreview = () => {
    const serviceData = {
      name: serviceName,
      type: serviceType,
      description,
      price: parseAmount(pricingTiers[0]?.price) ?? 0,
      duration: pricingTiers[0]?.duration || '',
      // Preview shows the offered extras by kind + headline price. Built through the real save
      // mapper so it matches what will persist. A per-distance one has no single number until a
      // trip is known, so its base fee stands in.
      additionalServices: additionalServices
        .filter((s) => s.enabled)
        .map((s) => ({ entry: s, dto: entryToAdditionalService(s) }))
        .map(({ entry, dto: a }) => ({
          name: a.kind ? addonLabel(tEnum, a) : extraTitle(entry),
          price:
            a.chargeType === AdditionalServiceChargeType.PerDistance
              ? (a.distancePrice?.baseFee ?? 0)
              : (a.price ?? 0),
        })),
      workingHours,
      isNew: !isEdit,
      // Where the service will be: its own address, else its provider's.
      location: currentAddress ? addressLabel(currentAddress) : null,
    };

    (navigation as any).navigate('ServicePreview', { service: serviceData });
  };

  // Only the two free-text fields at the top of the form join the chain — everything below is
  // pickers, toggles and repeatable rows, which Enter has no sensible order to walk through.
  const form = useFormChain(
    ['serviceName', { name: 'description', multiline: true }],
    () => void handleSave()
  );

  const handleSave = async () => {
    if (!serviceType || !serviceName || !description) {
      showAlert(t('addEditService.missingInfoTitle'), t('addEditService.missingInfoMsg'));
      return;
    }
    if (serviceProviderId == null) {
      showAlert(t('addEditService.noProviderTitle'), t('addEditService.noProviderMsg'));
      return;
    }
    if (acceptedSpecies === 0) {
      setShowSpeciesError(true);
      showAlert(t('addEditService.speciesRequiredTitle'), t('addEditService.speciesRequiredMsg'));
      return;
    }
    // A shared service needs hours customers can book. Without any it used to save, show up in
    // search with "Book Now", and dead-end at "hasn't set any working hours". The API refuses it
    // too; saying so here points at the section to fix.
    // A paused service takes none, so it may be saved without hours (as the API allows).
    if (isActive && !Object.values(workingHours).some((day) => day.enabled)) {
      setShowHoursError(true);
      showAlert(t('addEditService.hoursRequiredTitle'), t('addEditService.hoursRequiredMsg'));
      return;
    }
    // Every extra is one kind from the list (the API refuses one without), and one that fits the
    // service's type (a walk takes no bath): the API refuses the rest too.
    if (additionalServices.some((a) => !a.kind)) {
      showAlert(
        t('addEditService.extraKindRequiredTitle'),
        t('addEditService.extraKindRequiredMsg')
      );
      return;
    }
    if (additionalServices.some((a) => !kindFitsType(a.kind, offeredKinds))) {
      showAlert(
        t('addEditService.extraKindRequiredTitle'),
        t('addEditService.extraNotForType', { type: typeLabel(serviceType) })
      );
      return;
    }
    if (weightsInvalid) {
      showAlert(t('addEditService.petSize'), t('addEditService.petSizeInvalid'));
      return;
    }
    if (depositKind === 'percent' && !(depositNumber >= 1 && depositNumber <= 100)) {
      showAlert(t('addEditService.depositInvalidTitle'), t('addEditService.depositPercentInvalid'));
      return;
    }
    if (depositKind === 'fixed' && !(depositNumber > 0)) {
      showAlert(t('addEditService.depositInvalidTitle'), t('addEditService.depositFixedInvalid'));
      return;
    }
    const deposit: ServiceDeposit =
      depositKind === 'none' ? { kind: 'none' } : { kind: depositKind, value: depositNumber };
    setIsSaving(true);
    try {
      // New local photos are bulk-uploaded first; already-uploaded ones keep
      // their metadata from the original DTO.
      const photos = await buildServicePhotos(
        serviceImages.map((img, i) => ({ ...img, isSelected: i === mainImageIndex })),
        params?.serviceDto?.photos
      );
      // The service's own address as it should be saved: a new pick, null to go back to the
      // provider's location, or the saved one untouched.
      const address = resolveServiceAddressForSave(
        pickedAddress,
        params?.serviceDto?.address,
        useProviderLocation
      );
      // Only API-backed fields persist. The whole aggregate travels in ONE request: working
      // hours, duration tiers and the add-on catalog are all nested on the DTO (the flat
      // baseFee and the distance pricing — perKmFee / freeDistanceKm / maxDistanceKm — for a
      // location add-on, as a LocationBasedPriceDto). `pricing.basePrice` carries the cheapest
      // tier so the lean Home-rail display still shows a "from" price.
      const dto = uiToServiceDto(
        {
          serviceProviderId,
          id: params?.serviceDto?.id ?? undefined,
          serviceType,
          serviceName,
          description,
          pricingTiers,
          pricingUnit,
          maxPetCapacity: parseInt(maxPetCapacity, 10) || 1,
          acceptedSpecies,
          additionalServices,
          workingHours,
          photos,
          address,
          isActive,
          supportsLiveTracking: canTrack && supportsLiveTracking,
          leadTimeHours: noticeHours > 0 ? noticeHours : null,
          minWeightKg: weightOf(minWeightKg),
          maxWeightKg: weightOf(maxWeightKg),
          deposit,
          acceptedPayments,
          venue: effectiveVenue,
          visitMinutes: isPerVisit ? visitMinutes : undefined,
        },
        params?.serviceDto
      );
      if (isEdit && params?.serviceDto?.id != null) {
        await updateService(params.serviceDto.id, dto);
      } else {
        await createService(dto);
      }
      // The one change the nested write can't express: an empty `schedules` array means "leave
      // them alone", so switching every day off has to delete the stored windows explicitly.
      // Best-effort — the service itself is already saved, and re-running the save to retry
      // would create a second one.
      if (isEdit && dto.schedules?.length === 0 && params?.serviceDto?.schedules?.length) {
        try {
          await clearServiceSchedules(params.serviceDto.schedules);
        } catch (schedErr) {
          if (__DEV__) console.warn('[AddEditService] clearing working hours failed', schedErr);
          showError(t('addEditService.hoursSaveFailed'));
        }
      }
      release();
      navigation.goBack();
    } catch (e) {
      showError(getErrorMessage(e, t('addEditService.saveFailed')));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = () => {
    const serviceId = params?.serviceDto?.id;
    if (serviceId == null) return;
    showAlert(t('myServices.deleteTitle'), t('myServices.deleteMsg'), [
      { text: t('myServices.cancel'), style: 'cancel' },
      {
        text: t('myServices.delete'),
        style: 'destructive',
        onPress: async () => {
          setIsSaving(true);
          try {
            await deleteService(serviceId);
            release();
            navigation.goBack();
          } catch (e) {
            showError(getErrorMessage(e, t('myServices.deleteFailed')));
          } finally {
            setIsSaving(false);
          }
        },
      },
    ]);
  };

  const anyDayEnabled = Object.values(workingHours).some((day) => day.enabled);
  const hoursMissing = showHoursError && !anyDayEnabled;

  const previewButton = (
    <TouchableOpacity accessibilityRole="button" onPress={handlePreview}>
      <Text className="font-semibold text-white">{t('addEditService.preview')}</Text>
    </TouchableOpacity>
  );

  // Esc dismisses these dialogs — RN's onRequestClose only fires for Android's back button.
  useEscapeToClose(showTimePicker, () => setShowTimePicker(false));

  return (
    <ScreenLayout
      narrow
      showBackButton
      headerTitle={isEdit ? t('addEditService.titleEdit') : t('addEditService.titleAdd')}
      headerSubtitle={isEdit ? t('addEditService.subtitleEdit') : t('addEditService.subtitleAdd')}
      rightAction={previewButton}
      contentBg={isDarkMode ? 'bg-[#0f1621]' : 'bg-white'}>
      <ScrollView className={`flex-1 ${gutter.px} py-6`} showsVerticalScrollIndicator={false}>
        {isFirstService ? (
          <View
            className={`mb-4 flex-row rounded-2xl border px-4 py-3 ${
              isDarkMode ? 'border-brand-700 bg-[#12302a]' : 'border-brand-200 bg-brand-50'
            }`}>
            <Ionicons name="sparkles-outline" size={20} color={BRAND_GREEN} />
            <View className="ml-3 flex-1">
              <Text className={`text-sm font-bold ${textColor}`}>
                {t('addEditService.firstServiceTitle')}
              </Text>
              <Text className={`mt-1 text-sm ${subtextColor}`}>
                {t('addEditService.firstServiceBody')}
              </Text>
            </View>
          </View>
        ) : null}
        <FormCard>
          {/* Service Type — one of the kinds the partner offers, never preselected: each kind is
              priced on its own (G13). */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-2`}>
              {t('addEditService.serviceType')}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={(e) => {
                setPickerAnchor(anchorOf(e));
                setShowServiceTypeModal(true);
              }}
              className={`${inputBg} flex-row items-center justify-between rounded-xl px-4 py-3`}>
              <Text className={serviceType ? textColor : `${subtextColor}`}>
                {serviceType ? typeLabel(serviceType) : t('addEditService.selectServiceType')}
              </Text>
              <Ionicons name="chevron-down" size={20} color={isDarkMode ? '#9CA3AF' : '#6B7280'} />
            </TouchableOpacity>
            {offeredTypes ? (
              <Text className={`mt-1 text-xs ${subtextColor}`}>
                {t('addEditService.typeFromOffered')}
              </Text>
            ) : null}
          </View>

          {/* Service Name */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-2`}>
              {t('addEditService.serviceName')}
            </Text>
            <TextInput
              placeholder={t('addEditService.serviceNamePlaceholder')}
              placeholderTextColor={placeholderColor}
              className={`${inputBg} rounded-xl px-4 py-3 ${inputText}`}
              accessibilityLabel={withoutAsterisk(t('addEditService.serviceName'))}
              {...form.field('serviceName')}
              value={serviceName}
              onChangeText={setServiceName}
            />
          </View>

          {/* Description */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-2`}>
              {t('addEditService.descriptionLabel')}
            </Text>
            <TextInput
              placeholder={t('addEditService.descriptionPlaceholder')}
              placeholderTextColor={placeholderColor}
              className={`${inputBg} rounded-xl px-4 py-3 ${inputText}`}
              accessibilityLabel={withoutAsterisk(t('addEditService.descriptionLabel'))}
              {...form.field('description')}
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          {/* Service Location — the provider's, unless this service happens somewhere else */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-2`}>
              {t('addEditService.serviceLocation')}
            </Text>
            <Text className={`${subtextColor} mb-3 text-sm`}>
              {t('addEditService.serviceLocationHint')}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t('addEditService.serviceLocation')}
              onPress={() => setShowAddressPicker(true)}
              className={`${inputBg} flex-row items-center rounded-xl px-4 py-3`}>
              <Ionicons name="location-outline" size={20} color={BRAND_GREEN} />
              <Text
                className={`ml-3 flex-1 ${currentAddress ? inputText : subtextColor}`}
                numberOfLines={2}>
                {currentAddress
                  ? addressWithDetails(currentAddress, t)
                  : t('bookService.pickOnMap')}
              </Text>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={isDarkMode ? '#9CA3AF' : '#6B7280'}
              />
            </TouchableOpacity>
            {locationInherited ? (
              <Text className={`mt-1 text-xs ${subtextColor}`}>
                {t('addEditService.usesBusinessLocation')}
              </Text>
            ) : null}
            {ownAddress && providerLocation ? (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => {
                  setPickedAddress(null);
                  setUseProviderLocation(true);
                }}
                className="mt-2 flex-row items-center">
                <Ionicons name="business-outline" size={16} color={BRAND_GREEN} />
                <Text className={`ml-2 text-sm font-semibold ${linkText}`}>
                  {t('addEditService.useBusinessLocation')}
                </Text>
              </TouchableOpacity>
            ) : null}
            {customerPlace ? (
              <View className="mt-4">
                <Text className={`mb-2 text-sm font-semibold ${textColor}`}>
                  {t('placeMap.previewTitle')}
                </Text>
                {customerSeesMap ? (
                  <>
                    <LocationCard height={160} places={[customerPlace]} />
                    <Text className={`mt-2 text-xs ${subtextColor}`}>
                      {customerPlace.precision === 'exact'
                        ? t('placeMap.previewExact')
                        : t('placeMap.previewArea')}
                    </Text>
                  </>
                ) : (
                  <View className="flex-row items-center">
                    <Ionicons name="location-outline" size={16} color={BRAND_GREEN} />
                    <Text className={`ml-2 flex-1 text-sm ${subtextColor}`}>
                      {[
                        t('placeMap.comesToYou'),
                        areaName(currentAddress)
                          ? t('placeMap.basedAround', { place: areaName(currentAddress) })
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                )}
              </View>
            ) : null}
          </View>

          {/* Service Images */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-2`}>
              {t('addEditService.serviceImages')}
            </Text>
            <Text className={`${subtextColor} mb-3 text-sm`}>
              {t('addEditService.serviceImagesHint')}
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {serviceImages.map((img, index) => (
                <View key={index} className="relative" style={{ width: 80, height: 80 }}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    activeOpacity={0.8}
                    onPress={() => setMainImageIndex(index)}>
                    <Image
                      source={{ uri: img.uri }}
                      style={{
                        width: 80,
                        height: 80,
                        borderRadius: 12,
                        borderWidth: index === mainImageIndex ? 2 : 0,
                        borderColor: BRAND_GREEN,
                      }}
                      resizeMode="cover"
                    />
                  </TouchableOpacity>
                  {index === mainImageIndex && (
                    <View
                      className="absolute bottom-0 left-0 right-0 items-center bg-brand-500"
                      style={{
                        paddingVertical: 2,
                        borderBottomLeftRadius: 12,
                        borderBottomRightRadius: 12,
                      }}>
                      <Text style={{ color: ON_BRAND_GREEN, fontSize: 9, fontWeight: '700' }}>
                        {t('addPet.profileBadge')}
                      </Text>
                    </View>
                  )}
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={t('common.close')}
                    onPress={() => removeImage(index)}
                    className="absolute -right-1.5 -top-1.5 h-5 w-5 items-center justify-center rounded-full bg-red-500"
                    style={{ elevation: 3 }}>
                    <Ionicons name="close" size={12} color="white" />
                  </TouchableOpacity>
                </View>
              ))}
              <TouchableOpacity
                accessibilityRole="button"
                onPress={handleAddPhoto}
                className={`${inputBg} border ${borderColor} items-center justify-center rounded-xl border-dashed`}
                style={{ width: 80, height: 80 }}>
                <Ionicons name="camera-outline" size={24} color="#6B7280" />
                <Text className={`${subtextColor} mt-1 text-xs`}>
                  {t('addEditService.addPhoto')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Pets this service takes — per service, so prices can differ by species */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-2`}>
              {t('addEditService.acceptedPets')}
            </Text>
            <Text className={`${speciesMissing ? 'text-red-600' : subtextColor} mb-3 text-sm`}>
              {speciesMissing
                ? t('addEditService.speciesRequiredMsg')
                : t('addEditService.acceptedPetsHint')}
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {speciesOptions.map((opt) => {
                const active = (acceptedSpecies & opt.value) !== 0;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: active }}
                    // react-native-web reads aria-*, not accessibilityState.
                    aria-checked={active}
                    onPress={() => toggleSpecies(opt.value)}
                    className={`rounded-full border px-4 py-2 ${
                      active
                        ? `${isDarkMode ? 'bg-[#243447]' : 'bg-brand-50'} border-brand-500`
                        : `${speciesMissing ? 'border-red-400' : borderColor} ${cardBg}`
                    }`}>
                    <Text
                      className={`text-sm ${active ? `font-medium ${linkText}` : subtextColor}`}>
                      {tEnum('petSpeciesType', opt.value, opt.name)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Pricing & Duration */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-1`}>
              {t('addEditService.pricingDuration')}
            </Text>
            <Text className={`${subtextColor} mb-3 text-sm`}>
              {t('addEditService.pricingDurationHint')}
            </Text>
            {pricingTiers.map((tier, index) => (
              <View key={index} className="mb-3 flex-row items-center" style={{ gap: 8 }}>
                {/* Duration picker */}
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={(e) => {
                    setPickerAnchor(anchorOf(e));
                    setDurationModalIndex(index);
                    setShowDurationModal(true);
                  }}
                  className={`${inputBg} flex-1 flex-row items-center justify-between rounded-xl px-3 py-3`}>
                  <Text
                    className={`${tier.duration ? inputText : subtextColor} text-sm`}
                    numberOfLines={1}>
                    {tier.duration || t('addEditService.duration')}
                  </Text>
                  <Ionicons
                    name="chevron-down"
                    size={16}
                    color={isDarkMode ? '#9CA3AF' : '#6B7280'}
                  />
                </TouchableOpacity>

                {/* Price input — flex-1 fills remaining space before Remove */}
                <CurrencyInput
                  accessibilityLabel={t('addEditService.tierPrice', { n: index + 1 })}
                  currency={currencyCode}
                  containerClassName={`${inputBg} flex-1 rounded-xl px-3 py-3`}
                  inputClassName={`${inputText} text-sm`}
                  affixClassName={subtextColor}
                  placeholder="25"
                  placeholderTextColor={placeholderColor}
                  style={{ padding: 0, outlineStyle: 'none' } as any}
                  value={tier.price}
                  onChangeText={(value) => updatePricingTier(index, 'price', value)}
                  maxLength={5}
                />

                {/* Remove — fixed width so it always sits at the right edge */}
                {pricingTiers.length > 1 ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() => removePricingTier(index)}
                    style={{ width: 56, alignItems: 'flex-end' }}>
                    <Text className="text-sm font-medium text-red-500">
                      {t('addEditService.remove')}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <View style={{ width: 56 }} />
                )}
              </View>
            ))}
            <TouchableOpacity
              accessibilityRole="button"
              onPress={addPricingTier}
              className="items-center rounded-xl py-3"
              style={{
                borderWidth: 2,
                borderStyle: 'dashed',
                borderColor: isDarkMode ? '#374151' : '#D1D5DB',
              }}>
              <View className="flex-row items-center">
                <Ionicons name="add-circle-outline" size={20} color={BRAND_GREEN} />
                <Text className={`ml-2 font-semibold ${linkText}`}>
                  {t('addEditService.addPriceTier')}
                </Text>
              </View>
            </TouchableOpacity>

            {/* One price with no duration: say what it is per. With duration tiers each price is
                for its whole option, so there is nothing to choose. */}
            {pricesByUnit ? (
              <View className="mt-4">
                <Text className={`text-sm font-semibold ${textColor} mb-2`}>
                  {t('addEditService.priceUnit')}
                </Text>
                <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                  {(
                    [
                      [PricingUnit.PerVisit, 'durations.unitPerVisit'],
                      [PricingUnit.PerHour, 'durations.unitPerHour'],
                      [PricingUnit.PerDay, 'durations.unitPerDay'],
                      [PricingUnit.PerNight, 'durations.unitPerNight'],
                    ] as const
                  ).map(([unit, key]) => {
                    const active = pricingUnit === unit;
                    return (
                      <TouchableOpacity
                        key={unit}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: active }}
                        aria-checked={active}
                        onPress={() => setPricingUnit(unit)}
                        className={`rounded-full border px-4 py-2 ${
                          active
                            ? `border-brand-500 ${isDarkMode ? 'bg-[#243447]' : 'bg-brand-50'}`
                            : `${isDarkMode ? 'border-gray-700' : 'border-gray-300'} ${inputBg}`
                        }`}>
                        <Text
                          className={`text-sm ${active ? `font-semibold ${linkText}` : subtextColor}`}>
                          {t(key)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {pricingUnit !== PricingUnit.PerVisit ? (
                  <Text className={`${subtextColor} mt-2 text-xs`}>
                    {t('addEditService.priceUnitHint')}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>

          {/* Maximum Pet Capacity */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-2`}>
              {t('addEditService.maxCapacity')}
            </Text>
            <Text className={`${subtextColor} mb-2 text-sm`}>
              {t('addEditService.maxCapacityHint')}
            </Text>
            <View className={`${inputBg} flex-row items-center rounded-xl px-4 py-3`}>
              <Ionicons name="paw-outline" size={18} color={BRAND_GREEN} />
              <TextInput
                accessibilityLabel={withoutAsterisk(t('addEditService.maxCapacity'))}
                placeholder="1"
                placeholderTextColor={placeholderColor}
                className={`${inputText} ml-2 flex-1`}
                style={{ padding: 0, outlineStyle: 'none' } as any}
                value={maxPetCapacity}
                onChangeText={(value) => setMaxPetCapacity(value.replace(/[^0-9]/g, ''))}
                keyboardType="numeric"
                maxLength={3}
                selectionColor={BRAND_GREEN}
                cursorColor={BRAND_GREEN}
              />
            </View>
          </View>

          {/* Pet size: the weights this service takes */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-1`}>
              {t('addEditService.petSize')}
            </Text>
            <Text className={`${subtextColor} mb-2 text-sm`}>
              {t('addEditService.petSizeHint')}
            </Text>
            <View className="flex-row gap-3">
              {(
                [
                  ['petSizeFrom', minWeightKg, setMinWeightKg],
                  ['petSizeTo', maxWeightKg, setMaxWeightKg],
                ] as const
              ).map(([labelKey, value, setValue]) => (
                <View
                  key={labelKey}
                  className={`${inputBg} flex-1 flex-row items-center rounded-xl px-4 py-3`}>
                  <Text className={`${subtextColor} mr-2 text-sm`}>
                    {t(`addEditService.${labelKey}` as any)}
                  </Text>
                  <TextInput
                    accessibilityLabel={`${t('addEditService.petSize')}: ${t(`addEditService.${labelKey}` as any)}`}
                    placeholder="—"
                    placeholderTextColor={placeholderColor}
                    className={`${inputText} flex-1`}
                    style={{ padding: 0, outlineStyle: 'none' } as any}
                    value={value}
                    onChangeText={(text) => setValue(text.replace(/[^0-9.,]/g, ''))}
                    keyboardType="decimal-pad"
                    maxLength={5}
                    selectionColor={BRAND_GREEN}
                    cursorColor={BRAND_GREEN}
                  />
                  <Text className={`${subtextColor} ml-1 text-sm`}>kg</Text>
                </View>
              ))}
            </View>
            {weightsInvalid ? (
              <Text className="mt-1 text-xs text-red-500">
                {t('addEditService.petSizeInvalid')}
              </Text>
            ) : null}
          </View>

          {/* Booking notice */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-1`}>
              {t('addEditService.notice')}
            </Text>
            <Text className={`${subtextColor} mb-2 text-sm`}>{t('addEditService.noticeHint')}</Text>
            <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-2">
              {noticeOptions.map((h) => {
                const active = noticeHours === h;
                return (
                  <TouchableOpacity
                    key={h}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active }}
                    aria-checked={active}
                    onPress={() => setNoticeHours(h)}
                    className={`rounded-full border px-4 py-2 ${
                      active
                        ? `border-brand-500 ${isDarkMode ? 'bg-[#243447]' : 'bg-brand-50'}`
                        : `${isDarkMode ? 'border-gray-700' : 'border-gray-300'} ${inputBg}`
                    }`}>
                    <Text
                      className={`text-sm ${active ? `font-semibold ${linkText}` : subtextColor}`}>
                      {noticeLabel(h)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Deposit */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-1`}>
              {t('addEditService.deposit')}
            </Text>
            <Text className={`${subtextColor} mb-2 text-sm`}>
              {t('addEditService.depositHint')}
            </Text>
            <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-2">
              {(
                [
                  ['none', 'depositNone'],
                  ['percent', 'depositPercent'],
                  ['fixed', 'depositFixed'],
                ] as const
              ).map(([kind, labelKey]) => {
                const active = depositKind === kind;
                return (
                  <TouchableOpacity
                    key={kind}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active }}
                    aria-checked={active}
                    onPress={() => {
                      // The number means something else under the other kind: start it again.
                      if (kind !== depositKind) setDepositValue('');
                      setDepositKind(kind);
                    }}
                    className={`rounded-full border px-4 py-2 ${
                      active
                        ? `border-brand-500 ${isDarkMode ? 'bg-[#243447]' : 'bg-brand-50'}`
                        : `${isDarkMode ? 'border-gray-700' : 'border-gray-300'} ${inputBg}`
                    }`}>
                    <Text
                      className={`text-sm ${active ? `font-semibold ${linkText}` : subtextColor}`}>
                      {t(`addEditService.${labelKey}` as any)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {depositKind === 'percent' ? (
              <View className={`${inputBg} mt-2 flex-row items-center rounded-xl px-4 py-3`}>
                <TextInput
                  accessibilityLabel={t('addEditService.depositPercent')}
                  placeholder="20"
                  placeholderTextColor={placeholderColor}
                  className={`${inputText} flex-1`}
                  style={{ padding: 0, outlineStyle: 'none' } as any}
                  value={depositValue}
                  onChangeText={(text) => setDepositValue(text.replace(/[^0-9]/g, ''))}
                  keyboardType="numeric"
                  maxLength={3}
                  selectionColor={BRAND_GREEN}
                  cursorColor={BRAND_GREEN}
                />
                <Text className={`${subtextColor} ml-1 text-sm`}>%</Text>
              </View>
            ) : null}
            {depositKind === 'fixed' ? (
              <CurrencyInput
                currency={currencyCode}
                accessibilityLabel={t('addEditService.depositFixed')}
                containerClassName={`${inputBg} mt-2 rounded-xl px-4 py-3`}
                inputClassName={`${inputText} text-sm`}
                affixClassName={subtextColor}
                placeholder="300"
                placeholderTextColor={placeholderColor}
                style={{ padding: 0, outlineStyle: 'none' } as any}
                value={depositValue}
                onChangeText={(text: string) => setDepositValue(text.replace(/[^0-9.,]/g, ''))}
                keyboardType="decimal-pad"
              />
            ) : null}
          </View>

          {/* Ways of paying: cash skips the deposit, so a partner who wants it to hold offers card only. */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-1`}>
              {t('addEditService.payments')}
            </Text>
            <Text className={`${subtextColor} mb-2 text-sm`}>
              {t('addEditService.paymentsHint')}
            </Text>
            {choiceChips(
              [
                [AcceptedPayments.All, t('addEditService.paymentsBoth')],
                [AcceptedPayments.Card, t('addEditService.paymentsCard')],
                [AcceptedPayments.Cash, t('addEditService.paymentsCash')],
              ] as const,
              acceptedPayments as 1 | 2 | 3,
              setAcceptedPayments
            )}
          </View>

          {/* Where it takes place: at the customer's, a booking asks for the address. */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-1`}>
              {t('addEditService.venue')}
            </Text>
            <Text className={`${subtextColor} mb-2 text-sm`}>{t('addEditService.venueHint')}</Text>
            {choiceChips(
              [
                [ServiceVenue.AtProvider, t('addEditService.venueAtProvider')],
                [ServiceVenue.AtCustomer, t('addEditService.venueAtCustomer')],
                [ServiceVenue.Either, t('addEditService.venueEither')],
              ] as const,
              effectiveVenue as 0 | 1 | 2,
              setVenue
            )}
          </View>

          {/* A visit's length, for a per-visit price: what a customer books, and nothing else. */}
          {isPerVisit ? (
            <View className="mb-4">
              <Text className={`text-sm font-semibold ${textColor} mb-1`}>
                {t('addEditService.visitLength')}
              </Text>
              <Text className={`${subtextColor} mb-2 text-sm`}>
                {t('addEditService.visitLengthHint')}
              </Text>
              {choiceChips(
                [
                  [null, t('addEditService.visitLengthNone')],
                  ...visitOptions.map((m) => [m, lengthLabel(m)] as const),
                ] as const,
                visitMinutes,
                setVisitMinutes
              )}
            </View>
          ) : null}

          {/* Live tracking: only the kinds of service that move can share a location */}
          {canTrack ? (
            <TouchableOpacity
              accessibilityRole="switch"
              accessibilityState={{ checked: supportsLiveTracking }}
              aria-checked={supportsLiveTracking}
              onPress={() => setSupportsLiveTracking((on) => !on)}
              className={`${cardBg} border ${borderColor} mb-4 flex-row items-center justify-between rounded-xl px-4 py-3`}>
              <View className="mr-3 flex-1">
                <Text className={`text-sm font-semibold ${textColor}`}>
                  {t('addEditService.liveTracking')}
                </Text>
                <Text className={`${subtextColor} mt-0.5 text-xs`}>
                  {t('addEditService.liveTrackingHint')}
                </Text>
              </View>
              <View pointerEvents="none">
                <Switch
                  accessible={false}
                  value={supportsLiveTracking}
                  trackColor={{ false: '#D1D5DB', true: '#86EFAC' }}
                  thumbColor={supportsLiveTracking ? BRAND_GREEN : '#f4f3f4'}
                />
              </View>
            </TouchableOpacity>
          ) : null}

          {/* Taking bookings: off pauses the service without deleting it */}
          <TouchableOpacity
            accessibilityRole="switch"
            accessibilityState={{ checked: isActive }}
            aria-checked={isActive}
            onPress={() => setIsActive((on) => !on)}
            className={`${cardBg} border ${borderColor} mb-4 flex-row items-center justify-between rounded-xl px-4 py-3`}>
            <View className="mr-3 flex-1">
              <Text className={`text-sm font-semibold ${textColor}`}>
                {t('addEditService.takingBookings')}
              </Text>
              <Text className={`${subtextColor} mt-0.5 text-xs`}>
                {t('addEditService.takingBookingsHint')}
              </Text>
            </View>
            <View pointerEvents="none">
              <Switch
                accessible={false}
                value={isActive}
                trackColor={{ false: '#D1D5DB', true: '#86EFAC' }}
                thumbColor={isActive ? BRAND_GREEN : '#f4f3f4'}
              />
            </View>
          </TouchableOpacity>

          {/* Additional Services */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-1`}>
              {t('addEditService.additionalServicesOffered')}
            </Text>
            <Text className={`${subtextColor} mb-3 text-sm`}>
              {t('addEditService.additionalServicesHint')}
            </Text>

            {additionalServices.length === 0 && (
              <Text className={`${subtextColor} mb-3 text-sm italic`}>
                {t('addEditService.extraNoneYet')}
              </Text>
            )}

            {additionalServices.map((service, index) => {
              const transport = isTransportKind(service.kind);
              const perDistance =
                transport && service.chargeType === AdditionalServiceChargeType.PerDistance;
              return (
                <View
                  key={service.id ?? `new-${index}`}
                  className={`${inputBg} mb-3 rounded-xl border-2 border-brand-300 p-4`}>
                  {/* What the extra is, from the preset list (feedback 2026-10-26): the partner
                    picks a kind instead of typing a name, and customers read its translation. */}
                  <View className="mb-3 flex-row items-center justify-between">
                    <Text className={`${textColor} mr-2 flex-1 text-sm font-semibold`}>
                      {t('addEditService.extraKind')}
                    </Text>
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={() => removeAdditionalService(index)}
                      accessibilityLabel={t('addEditService.removeExtra')}>
                      <Ionicons
                        name="trash-outline"
                        size={20}
                        color={isDarkMode ? '#fff' : '#000'}
                      />
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={t('addEditService.extraKind')}
                    onPress={(e) => {
                      setPickerAnchor(anchorOf(e));
                      setKindMenuIndex(index);
                    }}
                    className={`${isDarkMode ? 'bg-[#1a2332]' : 'bg-white'} mb-2 flex-row items-center justify-between rounded-xl px-4 py-3`}>
                    <Text className={service.kind ? `${inputText} font-medium` : subtextColor}>
                      {service.kind ? extraTitle(service) : t('addEditService.extraChooseKind')}
                    </Text>
                    <Ionicons
                      name="chevron-down"
                      size={20}
                      color={isDarkMode ? '#9CA3AF' : '#6B7280'}
                    />
                  </TouchableOpacity>
                  {service.kind && !kindFitsType(service.kind, offeredKinds) ? (
                    <Text className="mb-2 text-xs text-red-500">
                      {t('addEditService.extraNotForType', { type: typeLabel(serviceType) })}
                    </Text>
                  ) : null}

                  {/* Offered on/off — keeps the config but hides it from new bookings */}
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() => patchAdditionalService(index, { enabled: !service.enabled })}
                    className="mb-3 flex-row items-center">
                    <Ionicons
                      name={service.enabled ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={service.enabled ? BRAND_GREEN : isDarkMode ? '#8b9cb3' : '#6b7280'}
                    />
                    <Text className={`${subtextColor} ml-2 text-sm`}>
                      {service.enabled
                        ? t('addEditService.extraActive')
                        : t('addEditService.extraInactive')}
                    </Text>
                  </TouchableOpacity>

                  {/* Charge type: flat fee vs priced by trip distance — a journey only */}
                  {transport ? (
                    <Text className={`${subtextColor} mb-2 text-sm`}>
                      {t('addEditService.chargeTypeHint')}
                    </Text>
                  ) : null}
                  {transport ? (
                    <View className="mb-3 flex-row gap-2">
                      {[
                        {
                          value: AdditionalServiceChargeType.Flat,
                          label: t('addEditService.chargeFlat'),
                        },
                        {
                          value: AdditionalServiceChargeType.PerDistance,
                          label: t('addEditService.chargePerDistance'),
                        },
                      ].map((opt) => (
                        <TouchableOpacity
                          accessibilityRole="button"
                          key={opt.value}
                          onPress={() => setChargeType(index, opt.value)}
                          className={`flex-1 rounded-xl px-3 py-2 ${
                            service.chargeType === opt.value
                              ? 'bg-brand-500'
                              : `${isDarkMode ? 'bg-[#1a2332]' : 'bg-white'}`
                          }`}>
                          <Text
                            className={`text-center text-sm ${
                              service.chargeType === opt.value
                                ? 'font-medium text-brand-900'
                                : textColor
                            }`}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  ) : null}

                  {/* Flat price */}
                  {!perDistance && (
                    <>
                      <Text className={`${subtextColor} mb-2 text-sm`}>
                        {t('addEditService.priceFreeHint')}
                      </Text>
                      <CurrencyInput
                        accessibilityLabel={t('addEditService.priceFreeHint')}
                        currency={currencyCode}
                        containerClassName={`${isDarkMode ? 'bg-[#1a2332]' : 'bg-white'} rounded-xl px-4 py-3`}
                        inputClassName={inputText}
                        affixClassName={subtextColor}
                        placeholder="0"
                        placeholderTextColor={placeholderColor}
                        value={service.price}
                        onChangeText={(value) =>
                          updateAdditionalServiceField(index, 'price', value)
                        }
                      />
                    </>
                  )}

                  {/* Distance-based pricing */}
                  {perDistance && (
                    <View>
                      {/* The trip it bills follows from the kind. */}
                      <Text className={`${subtextColor} mb-3 text-sm`}>
                        {tripHint(service.kind)}
                      </Text>

                      <Text className={`${subtextColor} mb-2 text-sm`}>
                        {t('addEditService.baseFeeHint')}
                      </Text>
                      <CurrencyInput
                        accessibilityLabel={t('addEditService.baseFeeHint')}
                        currency={currencyCode}
                        containerClassName={`${isDarkMode ? 'bg-[#1a2332]' : 'bg-white'} mb-3 rounded-xl px-4 py-3`}
                        inputClassName={inputText}
                        affixClassName={subtextColor}
                        placeholder="0"
                        placeholderTextColor={placeholderColor}
                        value={service.baseFee}
                        onChangeText={(value) =>
                          updateAdditionalServiceField(index, 'baseFee', value)
                        }
                      />

                      <Text className={`${subtextColor} mb-2 text-sm`}>
                        {t('addEditService.distancePricingHint')}
                      </Text>

                      {/* Per-km fee */}
                      <Text className={`${textColor} mb-1 text-sm font-medium`}>
                        {t('addEditService.perKmFee')}
                      </Text>
                      <CurrencyInput
                        accessibilityLabel={t('addEditService.perKmFee')}
                        currency={currencyCode}
                        containerClassName={`${isDarkMode ? 'bg-[#1a2332]' : 'bg-white'} mb-3 rounded-xl px-4 py-3`}
                        inputClassName={inputText}
                        affixClassName={subtextColor}
                        placeholder="0"
                        placeholderTextColor={placeholderColor}
                        value={service.perKmFee}
                        onChangeText={(value) =>
                          updateAdditionalServiceField(index, 'perKmFee', value)
                        }
                      />

                      {/* Free distance + Max distance: side by side on the phone, one per row
                          in the web form (feedback 2026-10-20). */}
                      <View className={isWebLayout ? 'gap-3' : 'flex-row gap-3'}>
                        <View className={isWebLayout ? '' : 'flex-1'}>
                          <Text className={`${textColor} mb-1 text-sm font-medium`}>
                            {t('addEditService.freeDistance')}
                          </Text>
                          <View
                            className={`${isDarkMode ? 'bg-[#1a2332]' : 'bg-white'} flex-row items-center rounded-xl px-4 py-3`}>
                            <TextInput
                              accessibilityLabel={t('addEditService.freeDistance')}
                              placeholder="0"
                              placeholderTextColor={placeholderColor}
                              className={`${inputText} flex-1`}
                              // minWidth:0 lets the input shrink within its
                              // flex-1 column so the "km" suffix stays inside the
                              // box on web (without it the input keeps its content
                              // width and pushes "km" past the card edge).
                              style={{ minWidth: 0 } as any}
                              value={service.freeDistanceKm}
                              onChangeText={(value) =>
                                updateAdditionalServiceField(index, 'freeDistanceKm', value)
                              }
                              keyboardType="numeric"
                            />
                            <Text className={`${subtextColor} ml-1`}>{t('addEditService.km')}</Text>
                          </View>
                        </View>
                        <View className={isWebLayout ? '' : 'flex-1'}>
                          <Text className={`${textColor} mb-1 text-sm font-medium`}>
                            {t('addEditService.maxDistance')}
                          </Text>
                          <View
                            className={`${isDarkMode ? 'bg-[#1a2332]' : 'bg-white'} flex-row items-center rounded-xl px-4 py-3`}>
                            <TextInput
                              accessibilityLabel={t('addEditService.maxDistance')}
                              placeholder="∞"
                              placeholderTextColor={placeholderColor}
                              className={`${inputText} flex-1`}
                              // See freeDistanceKm above — minWidth:0 keeps "km" inside the box.
                              style={{ minWidth: 0 } as any}
                              value={service.maxDistanceKm}
                              onChangeText={(value) =>
                                updateAdditionalServiceField(index, 'maxDistanceKm', value)
                              }
                              keyboardType="numeric"
                            />
                            <Text className={`${subtextColor} ml-1`}>{t('addEditService.km')}</Text>
                          </View>
                        </View>
                      </View>
                    </View>
                  )}
                </View>
              );
            })}

            <TouchableOpacity
              accessibilityRole="button"
              onPress={addAdditionalService}
              className={`${cardBg} border ${borderColor} flex-row items-center justify-center rounded-xl px-4 py-3`}>
              <Ionicons name="add" size={18} color={BRAND_GREEN} />
              <Text className={`ml-1 font-medium ${linkText}`}>{t('addEditService.addExtra')}</Text>
            </TouchableOpacity>
          </View>

          {/* Working Hours */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-1`}>
              {t('addEditService.workingHours')}
            </Text>
            <Text className={`${subtextColor} mb-3 text-sm`}>
              {t('addEditService.workingHoursHint')}
            </Text>

            {/* Late and overnight hours in one tap. */}
            <View className="mb-1 flex-row flex-wrap items-center gap-2">
              <View className="flex-row items-center">
                <Ionicons name="moon-outline" size={16} color={BRAND_GREEN} />
                <Text className={`ml-1.5 text-sm font-medium ${textColor}`}>
                  {t('addEditService.lateHours')}
                </Text>
              </View>
              {(
                [
                  ['late', 'addEditService.presetLate'],
                  ['overnight', 'addEditService.presetOvernight'],
                ] as const
              ).map(([kind, labelKey]) => (
                <TouchableOpacity
                  key={kind}
                  accessibilityRole="button"
                  onPress={() => applyLatePreset(kind)}
                  className={`${cardBg} rounded-full border border-brand-300 px-3 py-1.5`}>
                  <Text className={`text-sm font-medium ${linkText}`}>{t(labelKey)}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text className={`${subtextColor} mb-3 text-xs`}>{t('addEditService.lateHint')}</Text>

            {!anyDayEnabled && (
              <View
                className={`${hoursMissing ? 'border border-red-400 bg-red-50' : inputBg} mb-3 flex-row items-center rounded-xl p-4`}>
                <View
                  className={`mr-3 h-2 w-2 rounded-full ${hoursMissing ? 'bg-red-500' : 'bg-gray-400'}`}
                />
                <View className="flex-1">
                  <Text className={`${hoursMissing ? 'text-red-600' : subtextColor} font-medium`}>
                    {hoursMissing
                      ? t('addEditService.hoursRequiredMsg')
                      : t('addEditService.currentlyUnavailable')}
                  </Text>
                  <Text className={`${subtextColor} mt-1 text-xs`}>
                    {t('addEditService.basedOnSchedule')}
                  </Text>
                </View>
              </View>
            )}

            {Object.entries(workingHours).map(([day, hours]) => (
              <View key={day}>
                <TouchableOpacity
                  // The row is the control, so it carries the semantics: a switch, and whether it
                  // is on. The Switch beside the label is a picture of that state with its pointer
                  // events off — announcing it separately would report the day twice, the second
                  // time as a control that cannot be operated.
                  accessibilityRole="switch"
                  accessibilityState={{ checked: hours.enabled }}
                  // react-native-web reads aria-*, not accessibilityState.
                  aria-checked={hours.enabled}
                  onPress={() => toggleWorkingDay(day)}
                  className={`${cardBg} border ${borderColor} mb-2 flex-row items-center justify-between rounded-xl px-4 py-3`}>
                  <Text className={textColor}>{t(`days.${day.toLowerCase()}` as any)}</Text>
                  {/* Display-only — the row's onPress is the single toggle source
                    (a Switch onValueChange here would fire toggle a second time). */}
                  <View pointerEvents="none">
                    <Switch
                      accessible={false}
                      value={hours.enabled}
                      trackColor={{ false: '#D1D5DB', true: '#86EFAC' }}
                      thumbColor={hours.enabled ? BRAND_GREEN : '#f4f3f4'}
                    />
                  </View>
                </TouchableOpacity>

                {hours.enabled && (
                  <View
                    className={`${inputBg} -mt-1 mb-3 rounded-xl border-2 border-brand-300 p-4`}>
                    <View className="flex-row gap-3">
                      <View className="flex-1">
                        <Text className={`${subtextColor} mb-2 text-sm`}>
                          {t('addEditService.startTime')}
                        </Text>
                        <TouchableOpacity
                          accessibilityRole="button"
                          onPress={(e) => openTimePicker(day, 'start', anchorOf(e))}
                          className={`${cardBg} border ${borderColor} flex-row items-center justify-between rounded-xl px-4 py-3`}>
                          <Text className={textColor}>{hours.startTime}</Text>
                          <Ionicons name="time-outline" size={20} color="#6B7280" />
                        </TouchableOpacity>
                      </View>
                      <View className="flex-1">
                        <Text className={`${subtextColor} mb-2 text-sm`}>
                          {t('addEditService.endTime')}
                        </Text>
                        <TouchableOpacity
                          accessibilityRole="button"
                          onPress={(e) => openTimePicker(day, 'end', anchorOf(e))}
                          className={`${cardBg} border ${borderColor} flex-row items-center justify-between rounded-xl px-4 py-3`}>
                          <Text className={textColor}>
                            {hours.endTime}
                            {/* Runs past midnight: say so where the time is read. */}
                            {isOvernightHours(hours.startTime, hours.endTime) ? (
                              <Text className={`text-xs ${linkText}`}>
                                {' '}
                                ({t('addEditService.nextDay')})
                              </Text>
                            ) : null}
                          </Text>
                          <Ionicons name="time-outline" size={20} color="#6B7280" />
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* A split day: a second window, e.g. 08:00–12:00 and 17:00–21:00. */}
                    {hours.second ? (
                      <View className="mt-3 flex-row items-end gap-3">
                        <View className="flex-1">
                          <TouchableOpacity
                            accessibilityRole="button"
                            onPress={(e) => openTimePicker(day, 'start2', anchorOf(e))}
                            className={`${cardBg} border ${borderColor} flex-row items-center justify-between rounded-xl px-4 py-3`}>
                            <Text className={textColor}>{hours.second.startTime}</Text>
                            <Ionicons name="time-outline" size={20} color="#6B7280" />
                          </TouchableOpacity>
                        </View>
                        <View className="flex-1">
                          <TouchableOpacity
                            accessibilityRole="button"
                            onPress={(e) => openTimePicker(day, 'end2', anchorOf(e))}
                            className={`${cardBg} border ${borderColor} flex-row items-center justify-between rounded-xl px-4 py-3`}>
                            <Text className={textColor}>
                              {hours.second.endTime}
                              {isOvernightHours(hours.second.startTime, hours.second.endTime) ? (
                                <Text className={`text-xs ${linkText}`}>
                                  {' '}
                                  ({t('addEditService.nextDay')})
                                </Text>
                              ) : null}
                            </Text>
                            <Ionicons name="time-outline" size={20} color="#6B7280" />
                          </TouchableOpacity>
                        </View>
                        <TouchableOpacity
                          accessibilityRole="button"
                          accessibilityLabel={t('addEditService.removeSecondTime')}
                          onPress={() => setSecondWindow(day, false)}
                          className="h-12 w-10 items-center justify-center">
                          <Ionicons name="close-circle-outline" size={22} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity
                        accessibilityRole="button"
                        onPress={() => setSecondWindow(day, true)}
                        className="mt-3 flex-row items-center">
                        <Ionicons name="add-circle-outline" size={18} color={BRAND_GREEN} />
                        <Text className={`ml-1.5 text-sm font-medium ${linkText}`}>
                          {t('addEditService.addSecondTime')}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            ))}
          </View>

          {/* Save / Update Button */}
          <TouchableOpacity
            accessibilityRole="button"
            onPress={handleSave}
            disabled={isSaving}
            className={`mt-4 items-center rounded-2xl bg-brand-500 py-4 ${isEdit ? 'mb-3' : 'mb-6'}`}
            style={{ opacity: isSaving ? 0.7 : 1 }}>
            {isSaving ? (
              <ActivityIndicator color={ON_BRAND_GREEN} />
            ) : (
              <Text className="text-lg font-bold text-brand-900">
                {isEdit ? t('addEditService.updateService') : t('addEditService.saveService')}
              </Text>
            )}
          </TouchableOpacity>

          {/* Delete Button — edit mode only */}
          {isEdit && (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={handleDelete}
              disabled={isSaving}
              className="mb-6 flex-row items-center justify-center rounded-2xl border-2 border-red-500 py-4"
              style={{ opacity: isSaving ? 0.7 : 1 }}>
              <Ionicons name="trash-outline" size={18} color="#EF4444" />
              <Text className="ml-2 text-lg font-bold text-red-500">
                {t('addEditService.deleteService')}
              </Text>
            </TouchableOpacity>
          )}
        </FormCard>
      </ScrollView>

      {/* Service type and duration: a dropdown under the field on the web design, a sheet on a
          phone. */}
      <SelectMenu
        visible={showServiceTypeModal}
        onClose={() => setShowServiceTypeModal(false)}
        anchor={pickerAnchor}
        title={t('addEditService.selectServiceTypeModal')}
        options={typeOptions.map((type) => ({
          key: String(type),
          label: typeLabel(type),
          selected: serviceType === type,
          onSelect: () => setServiceType(type),
        }))}
      />
      {/* What an extra is: the kinds that fit the service's type, less those another row of this
          service already offers. */}
      <SelectMenu
        visible={kindMenuIndex !== null}
        onClose={() => setKindMenuIndex(null)}
        anchor={pickerAnchor}
        title={t('addEditService.extraKind')}
        options={kindsForType(offeredKinds)
          .filter(
            (kind) =>
              kindMenuIndex === null ||
              additionalServices[kindMenuIndex]?.kind === kind ||
              !additionalServices.some((a, i) => i !== kindMenuIndex && a.kind === kind)
          )
          .map((kind) => ({
            key: String(kind),
            label: tEnum('additionalServiceKind', kind),
            selected: kindMenuIndex !== null && additionalServices[kindMenuIndex]?.kind === kind,
            onSelect: () => kindMenuIndex !== null && setKind(kindMenuIndex, kind),
          }))}
      />
      <SelectMenu
        visible={showDurationModal}
        onClose={() => setShowDurationModal(false)}
        anchor={pickerAnchor}
        title={t('addEditService.selectDuration')}
        minWidth={160}
        options={DURATION_OPTIONS.map((option) => ({
          key: option,
          label: option,
          selected: pricingTiers[durationModalIndex]?.duration === option,
          onSelect: () => updatePricingTier(durationModalIndex, 'duration', option),
        }))}
      />

      {/* Map picker for the service location — opens on the current address's
          pin when there is one, else the user's current location */}
      {showAddressPicker && (
        <MapAddressPicker
          visible
          title={t('addEditService.serviceLocation')}
          initialAddress={currentAddress}
          initialRegion={
            currentAddress?.location
              ? {
                  latitude: currentAddress.location.latitude,
                  longitude: currentAddress.location.longitude,
                }
              : { latitude: location.latitude, longitude: location.longitude }
          }
          isDarkMode={isDarkMode}
          onClose={() => setShowAddressPicker(false)}
          onSelect={(picked) => {
            setPickedAddress(picked);
            setUseProviderLocation(false);
          }}
        />
      )}

      {/* Time picker: under the field on the web design, a dialog on a phone. */}
      {isWebLayout ? (
        <AnchoredPopover
          visible={showTimePicker}
          onClose={() => setShowTimePicker(false)}
          anchor={pickerAnchor}
          width={340}
          maxHeight={460}>
          <TimePicker
            bare
            value={selectedTime}
            onChange={handleTimeChange}
            onClose={() => setShowTimePicker(false)}
            isDarkMode={isDarkMode}
          />
        </AnchoredPopover>
      ) : showTimePicker ? (
        <Modal
          visible={showTimePicker}
          transparent
          animationType="fade"
          onRequestClose={() => setShowTimePicker(false)}>
          <View className={`flex-1 items-center justify-center bg-black/50 ${gutter.px}`}>
            <View className="w-full max-w-sm">
              <TimePicker
                value={selectedTime}
                onChange={handleTimeChange}
                onClose={() => setShowTimePicker(false)}
                isDarkMode={isDarkMode}
              />
            </View>
          </View>
        </Modal>
      ) : null}
    </ScreenLayout>
  );
}
