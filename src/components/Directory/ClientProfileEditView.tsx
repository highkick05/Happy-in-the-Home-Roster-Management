import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  ArrowLeft,
  User,
  Layers,
  Wallet,
  Save,
  Loader2,
  Check,
  X,
  Search,
  AlertCircle,
  Calculator,
  ArrowRight,
  Phone,
  Mail,
  MapPin,
  Shield,
  FileText,
  Users,
  Upload,
} from 'lucide-react';
import CustomDatePicker from '../ui/CustomDatePicker';
import { getAvatarUrl } from '../../utils/avatar';
import CarePlanPhotosSection, {
  CarePlanImage,
  PendingCarePlanPhoto,
  CarePlanPhotosHandle,
} from './CarePlanPhotosSection';

type EditTab = 'info' | 'services' | 'funding';

interface ClientFormData {
  firstName: string;
  lastName: string;
  ndisNumber: string;
  carePlanDetails: string;
  contactEmail: string;
  contactPhone: string;
  providerId: number | string;
  careCoordinatorId: number | string;
  dob: string;
  joinedDate: string;
  fundingType: string;
  myAgedCareId: string;
  homeCareSubType: string;
  homeCareLevelOrClass: string;
  address: string;
  representativeName: string;
  representativePhone: string;
  representativeEmail: string;
  serviceIds: number[];
  careCoordinationFee: number | string;
  managementFee: number | string;
  billingTier: string;
  historicalMonthlyCap: number | string;
  assessedIndependencePct: number | string;
  assessedEverydayLivingPct: number | string;
  avatarUrl: string;
}

const AVATAR_SEEDS = [
  'James', 'Mary', 'Robert', 'Patricia', 'John', 'Jennifer', 'Michael', 'Linda', 'David', 'Elizabeth',
  'William', 'Barbara', 'Richard', 'Susan', 'Joseph', 'Jessica', 'Thomas', 'Sarah', 'Charles', 'Karen',
  'Christopher', 'Lisa', 'Daniel', 'Nancy', 'Matthew', 'Betty', 'Anthony', 'Margaret', 'Mark', 'Sandra',
  'Donald', 'Ashley', 'Steven', 'Kimberly', 'Paul', 'Emily', 'Andrew', 'Donna', 'Joshua', 'Michelle',
  'Kenneth', 'Carol', 'Kevin', 'Amanda', 'Brian', 'Melissa', 'George', 'Deborah', 'Edward', 'Stephanie',
];

const AVATAR_PRESETS = AVATAR_SEEDS.map(
  (seed) =>
    `https://api.dicebear.com/9.x/avataaars/svg?seed=${seed}&mouth=smile,twinkle&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf`
);

const INPUT_CLASS =
  'w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-[#E6EDF3] outline-none focus:border-brand-blue transition-colors placeholder-zinc-600 disabled:opacity-50 disabled:cursor-not-allowed';

const LABEL_CLASS = 'block text-[12px] font-medium text-[#8B949E] mb-1.5';

function buildEmptyForm(defaultCareCoord: number, initialFundingType: string): ClientFormData {
  return {
    firstName: '',
    lastName: '',
    ndisNumber: '',
    carePlanDetails: '',
    contactEmail: '',
    contactPhone: '',
    providerId: '',
    careCoordinatorId: '',
    dob: '',
    joinedDate: '',
    fundingType: initialFundingType === 'HOME_CARE' ? 'HOME_CARE' : 'NDIS',
    myAgedCareId: '',
    homeCareSubType: 'HCP',
    homeCareLevelOrClass: 'Level 1',
    address: '',
    representativeName: '',
    representativePhone: '',
    representativeEmail: '',
    serviceIds: [],
    careCoordinationFee: defaultCareCoord,
    managementFee: '',
    billingTier: 'SAH_Full_Pensioner',
    historicalMonthlyCap: 0,
    assessedIndependencePct: 5,
    assessedEverydayLivingPct: 17.5,
    avatarUrl: getAvatarUrl(Math.random().toString(36).substring(7)),
  };
}

function hydrateFormFromClient(client: any, defaultCareCoord: number): ClientFormData {
  const tier = client.billing_tier || 'SAH_Full_Pensioner';

  const assessedIndependencePct = (() => {
    if (tier === 'Grandfathered') return 0;
    if (tier === 'SAH_Full_Pensioner') return 5;
    if (tier === 'SAH_Self_Funded') return 50;
    if (
      client.assessed_independence_pct !== undefined &&
      client.assessed_independence_pct !== null &&
      Number(client.assessed_independence_pct) > 0
    ) {
      return Number(client.assessed_independence_pct);
    }
    return 5;
  })();

  const assessedEverydayLivingPct = (() => {
    if (tier === 'Grandfathered') return 0;
    if (tier === 'SAH_Full_Pensioner') return 17.5;
    if (tier === 'SAH_Self_Funded') return 80;
    if (
      client.assessed_everyday_living_pct !== undefined &&
      client.assessed_everyday_living_pct !== null &&
      Number(client.assessed_everyday_living_pct) > 0
    ) {
      return Number(client.assessed_everyday_living_pct);
    }
    return 17.5;
  })();

  return {
    firstName: client.first_name || '',
    lastName: client.last_name || '',
    ndisNumber: client.ndis_number || '',
    carePlanDetails: client.care_plan_details || '',
    contactEmail: client.contact_email || '',
    contactPhone: client.contact_phone || '',
    providerId: client.provider_id || '',
    careCoordinatorId: client.care_coordinator_id || '',
    dob: client.dob || '',
    joinedDate: client.joined_date
      ? String(client.joined_date).split('T')[0]
      : client.created_at
      ? new Date(client.created_at).toISOString().split('T')[0]
      : '',
    fundingType: client.funding_type || 'NDIS',
    myAgedCareId: client.my_aged_care_id || '',
    homeCareSubType: client.home_care_sub_type || 'HCP',
    homeCareLevelOrClass: client.home_care_level_or_class || 'Level 1',
    address: client.address || '',
    representativeName: client.representative_name || '',
    representativePhone: client.representative_phone || '',
    representativeEmail: client.representative_email || '',
    serviceIds: Array.isArray(client.service_ids) ? client.service_ids : [],
    careCoordinationFee:
      client.care_coordination_fee !== undefined && client.care_coordination_fee !== null
        ? client.care_coordination_fee
        : defaultCareCoord,
    managementFee:
      client.management_fee !== undefined && client.management_fee !== null ? client.management_fee : '',
    billingTier: tier,
    historicalMonthlyCap:
      client.historical_monthly_cap !== undefined && client.historical_monthly_cap !== null
        ? client.historical_monthly_cap
        : 0,
    assessedIndependencePct,
    assessedEverydayLivingPct,
    avatarUrl: getAvatarUrl(client.avatar_url || client.first_name || 'Client'),
  };
}

export default function ClientProfileEditView() {
  const { id } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { token } = useAuth();

  const isNewMode = !id || id === 'new';
  const initialFundingParam = searchParams.get('funding') || 'NDIS';

  const [activeTab, setActiveTab] = useState<EditTab>('info');
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ firstName?: boolean; lastName?: boolean }>({});

  const [providers, setProviders] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [careCoordinators, setCareCoordinators] = useState<any[]>([]);
  const [defaultFeeRates, setDefaultFeeRates] = useState<{ careCoord: number; mgmt: number }>({
    careCoord: 20,
    mgmt: 10,
  });
  const [serviceSearchQuery, setServiceSearchQuery] = useState('');
  const [addressSuggestions, setAddressSuggestions] = useState<string[]>([]);
  const [showAddressDropdown, setShowAddressDropdown] = useState(false);
  const [loadingAddressSuggestions, setLoadingAddressSuggestions] = useState(false);
  const [highlightedAddressIdx, setHighlightedAddressIdx] = useState<number>(-1);
  const addressQueryRef = useRef<string>('');
  const addressFetchTimerRef = useRef<number | null>(null);
  const addressAbortRef = useRef<AbortController | null>(null);

  const [formData, setFormData] = useState<ClientFormData>(() =>
    buildEmptyForm(20, initialFundingParam)
  );
  const [initialSnapshot, setInitialSnapshot] = useState<string>('');
  const [carePlanImages, setCarePlanImages] = useState<CarePlanImage[]>([]);
  const [pendingCarePlanPhotos, setPendingCarePlanPhotos] = useState<PendingCarePlanPhoto[]>([]);
  const pendingPhotosRef = useRef<PendingCarePlanPhoto[]>([]);
  const [isDraggingCarePlanFiles, setIsDraggingCarePlanFiles] = useState(false);
  const carePlanPhotosRef = useRef<CarePlanPhotosHandle | null>(null);

  const firstNameRef = useRef<HTMLInputElement | null>(null);
  const lastNameRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    pendingPhotosRef.current = pendingCarePlanPhotos;
  }, [pendingCarePlanPhotos]);

  useEffect(() => {
    return () => {
      if (addressFetchTimerRef.current) window.clearTimeout(addressFetchTimerRef.current);
      if (addressAbortRef.current) addressAbortRef.current.abort();
      pendingPhotosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, []);

  const triggerAddressSearch = (rawValue: string) => {
    const trimmed = rawValue.trim();
    addressQueryRef.current = trimmed;
    setHighlightedAddressIdx(-1);

    if (addressFetchTimerRef.current) {
      window.clearTimeout(addressFetchTimerRef.current);
      addressFetchTimerRef.current = null;
    }
    if (addressAbortRef.current) {
      addressAbortRef.current.abort();
      addressAbortRef.current = null;
    }

    if (trimmed.length < 3) {
      setAddressSuggestions([]);
      setShowAddressDropdown(false);
      setLoadingAddressSuggestions(false);
      return;
    }

    setLoadingAddressSuggestions(true);
    addressFetchTimerRef.current = window.setTimeout(async () => {
      const controller = new AbortController();
      addressAbortRef.current = controller;
      try {
        const res = await fetch(
          `/api/places/autocomplete?input=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          setAddressSuggestions([]);
          setShowAddressDropdown(false);
          return;
        }
        const data = await res.json();
        if (addressQueryRef.current !== trimmed) return;

        let formatted: string[] = [];
        if (Array.isArray(data)) {
          formatted = data.filter(Boolean);
        } else if (Array.isArray(data?.suggestions)) {
          formatted = data.suggestions
            .map((s: any) => s.placePrediction?.text?.text || '')
            .filter(Boolean);
        }
        setAddressSuggestions(formatted);
        setShowAddressDropdown(formatted.length > 0);
        setHighlightedAddressIdx(-1);
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setAddressSuggestions([]);
          setShowAddressDropdown(false);
        }
      } finally {
        if (addressQueryRef.current === trimmed) {
          setLoadingAddressSuggestions(false);
        }
      }
    }, 250);
  };

  const selectAddressSuggestion = (suggestion: string) => {
    if (addressFetchTimerRef.current) {
      window.clearTimeout(addressFetchTimerRef.current);
      addressFetchTimerRef.current = null;
    }
    if (addressAbortRef.current) {
      addressAbortRef.current.abort();
      addressAbortRef.current = null;
    }
    addressQueryRef.current = suggestion;
    setFormData((prev) => ({ ...prev, address: suggestion }));
    setAddressSuggestions([]);
    setShowAddressDropdown(false);
    setLoadingAddressSuggestions(false);
    setHighlightedAddressIdx(-1);
  };

  useEffect(() => {
    let cancelled = false;

    const loadAll = async () => {
      if (!token) return;
      setLoading(true);
      setNotFound(false);
      setErrorMessage(null);

      try {
        const headers = { Authorization: `Bearer ${token}` };

        const [ratesRes, providersRes, servicesRes, staffRes, clientRes] = await Promise.all([
          fetch('/api/funding-rates', { headers }),
          fetch('/api/providers', { headers }),
          fetch('/api/services', { headers }),
          fetch('/api/staff', { headers }),
          isNewMode ? Promise.resolve(null) : fetch(`/api/clients/${id}`, { headers }),
        ]);

        if (cancelled) return;

        let careCoordDefault = 20;
        let mgmtDefault = 10;
        if (ratesRes.ok) {
          try {
            const ratesData = await ratesRes.json();
            if (ratesData) {
              if (ratesData.defaultCareCoordinationFee !== undefined) {
                careCoordDefault = Number(ratesData.defaultCareCoordinationFee);
              }
              if (ratesData.defaultManagementFee !== undefined) {
                mgmtDefault = Number(ratesData.defaultManagementFee);
              }
            }
          } catch {
            // Keep defaults
          }
        }
        setDefaultFeeRates({ careCoord: careCoordDefault, mgmt: mgmtDefault });

        if (providersRes.ok) {
          const text = await providersRes.text();
          try {
            const parsed = text ? JSON.parse(text) : [];
            setProviders(Array.isArray(parsed) ? parsed : []);
          } catch {
            setProviders([]);
          }
        }

        if (servicesRes.ok) {
          const text = await servicesRes.text();
          try {
            const parsed = text ? JSON.parse(text) : [];
            setServices(Array.isArray(parsed) ? parsed : []);
          } catch {
            setServices([]);
          }
        }

        if (staffRes.ok) {
          try {
            const staffData = await staffRes.json();
            if (Array.isArray(staffData)) {
              const coords = staffData.filter((s: any) => {
                if (!s || s.status === 'SUSPENDED') return false;
                if (s.primary_position === 'Care Coordinator') return true;
                if (!s.additional_positions) return false;
                try {
                  const parsed = Array.isArray(s.additional_positions)
                    ? s.additional_positions
                    : JSON.parse(s.additional_positions);
                  return Array.isArray(parsed) && parsed.includes('Care Coordinator');
                } catch {
                  return false;
                }
              });
              setCareCoordinators(coords);
            }
          } catch {
            setCareCoordinators([]);
          }
        }

        if (!isNewMode) {
          if (!clientRes || !clientRes.ok) {
            setNotFound(true);
            setLoading(false);
            return;
          }
          const clientData = await clientRes.json();
          if (cancelled) return;
          const hydrated = hydrateFormFromClient(clientData, careCoordDefault);
          setFormData(hydrated);
          setInitialSnapshot(JSON.stringify(hydrated));
          setCarePlanImages(Array.isArray(clientData.care_plan_images) ? clientData.care_plan_images : []);
          setPendingCarePlanPhotos((prev) => {
            prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
            return [];
          });
        } else {
          const empty = buildEmptyForm(careCoordDefault, initialFundingParam);
          setFormData(empty);
          setInitialSnapshot(JSON.stringify(empty));
          setCarePlanImages([]);
        }
      } catch (err) {
        console.error('Failed to load client profile editor:', err);
        if (!cancelled) {
          setErrorMessage('Failed to load client details. Please refresh and try again.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadAll();
    return () => {
      cancelled = true;
    };
  }, [id, isNewMode, token, initialFundingParam]);

  const isDirty = useMemo(() => {
    if (pendingCarePlanPhotos.length > 0) return true;
    if (!initialSnapshot) return false;
    return JSON.stringify(formData) !== initialSnapshot;
  }, [formData, initialSnapshot, pendingCarePlanPhotos.length]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    if (name === 'firstName' && fieldErrors.firstName) {
      setFieldErrors((prev) => ({ ...prev, firstName: false }));
    }
    if (name === 'lastName' && fieldErrors.lastName) {
      setFieldErrors((prev) => ({ ...prev, lastName: false }));
    }
    if (errorMessage) setErrorMessage(null);

    setFormData((prev) => {
      const updated: ClientFormData = { ...prev, [name]: value };
      if (name === 'homeCareSubType') {
        updated.homeCareLevelOrClass = value === 'SAH' ? 'Class 1' : 'Level 1';
      } else if (name === 'fundingType' && value === 'HOME_CARE') {
        if (!updated.homeCareSubType) updated.homeCareSubType = 'HCP';
        if (!updated.homeCareLevelOrClass) updated.homeCareLevelOrClass = 'Level 1';
        if (!updated.billingTier) updated.billingTier = 'SAH_Full_Pensioner';
        if (updated.billingTier === 'SAH_Full_Pensioner') {
          updated.assessedIndependencePct = 5;
          updated.assessedEverydayLivingPct = 17.5;
        } else if (updated.billingTier === 'SAH_Self_Funded') {
          updated.assessedIndependencePct = 50;
          updated.assessedEverydayLivingPct = 80;
        } else if (updated.billingTier === 'Grandfathered') {
          updated.assessedIndependencePct = 0;
          updated.assessedEverydayLivingPct = 0;
        }
      } else if (name === 'billingTier') {
        if (value === 'Grandfathered') {
          updated.assessedIndependencePct = 0;
          updated.assessedEverydayLivingPct = 0;
        } else if (value === 'SAH_Full_Pensioner') {
          updated.assessedIndependencePct = 5;
          updated.assessedEverydayLivingPct = 17.5;
        } else if (value === 'SAH_Self_Funded') {
          updated.assessedIndependencePct = 50;
          updated.assessedEverydayLivingPct = 80;
        } else if (value === 'SAH_Part_Pensioner') {
          const ind = Number(prev.assessedIndependencePct);
          const ev = Number(prev.assessedEverydayLivingPct);
          updated.assessedIndependencePct = ind >= 5 && ind <= 50 ? ind : 5;
          updated.assessedEverydayLivingPct = ev >= 17.5 && ev <= 80 ? ev : 17.5;
        } else if (value === 'Hybrid') {
          const ind = Number(prev.assessedIndependencePct);
          const ev = Number(prev.assessedEverydayLivingPct);
          updated.assessedIndependencePct = ind > 0 ? ind : 5;
          updated.assessedEverydayLivingPct = ev > 0 ? ev : 17.5;
        }
      }
      return updated;
    });
  };

  const toggleService = (serviceId: number) => {
    setFormData((prev) => {
      const isSelected = prev.serviceIds.includes(serviceId);
      return {
        ...prev,
        serviceIds: isSelected
          ? prev.serviceIds.filter((sid) => sid !== serviceId)
          : [...prev.serviceIds, serviceId],
      };
    });
  };

  const isHomeCareFunding =
    formData.fundingType === 'HOME_CARE' ||
    formData.fundingType === 'Home Care' ||
    formData.fundingType === 'HCP';

  const eligibleServices = useMemo(() => {
    return services
      .filter((s) => {
        if (isHomeCareFunding) {
          if (s.type === 'NDIS') return false;
          return (
            s.type === 'HOME_CARE' ||
            s.type === 'Home Care' ||
            s.type === 'HCP' ||
            (s.rates_json &&
              (typeof s.rates_json === 'string'
                ? s.rates_json.includes('Weekday')
                : s.rates_json?.['Weekday'] !== undefined ||
                  s.rates_json?.['Weekday (Non-Standard)'] !== undefined))
          );
        }
        return s.type === 'NDIS' || !s.type;
      })
      .sort((a, b) => (a.code || '').localeCompare(b.code || ''));
  }, [services, isHomeCareFunding]);

  const filteredAvailableServices = useMemo(() => {
    const q = serviceSearchQuery.trim().toLowerCase();
    if (!q) return eligibleServices;
    return eligibleServices.filter(
      (s) =>
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.code || '').toLowerCase().includes(q)
    );
  }, [eligibleServices, serviceSearchQuery]);

  const selectedServicesList = useMemo(() => {
    return services
      .filter((s) => formData.serviceIds.includes(s.id))
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  }, [services, formData.serviceIds]);

  const handleBack = () => {
    if (isNewMode) {
      navigate('/clients', { replace: true });
    } else {
      navigate(`/clients/${id}`, { replace: true });
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const missingFirst = !formData.firstName.trim();
    const missingLast = !formData.lastName.trim();

    if (missingFirst || missingLast) {
      setFieldErrors({ firstName: missingFirst, lastName: missingLast });
      setErrorMessage('Please enter both First Name and Last Name before saving.');
      setActiveTab('info');
      setTimeout(() => {
        if (missingFirst) {
          firstNameRef.current?.focus();
        } else if (missingLast) {
          lastNameRef.current?.focus();
        }
      }, 50);
      return;
    }

    setSaving(true);
    setErrorMessage(null);

    try {
      const url = isNewMode ? '/api/clients' : `/api/clients/${id}`;
      const method = isNewMode ? 'POST' : 'PUT';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        let savedId = id;
        if (isNewMode) {
          try {
            const created = await res.json();
            if (created?.id) savedId = String(created.id);
          } catch {
            // Fallback to directory if no id returned
          }
        }

        if (isNewMode && savedId && pendingCarePlanPhotos.length > 0) {
          try {
            const uploadBody = new FormData();
            const captionsPayload: string[] = [];
            pendingCarePlanPhotos.forEach((p) => {
              let fileToSend = p.file;
              const nameStr = p.file.name || '';
              if (!nameStr.includes('.')) {
                const extFromMime =
                  p.file.type === 'image/png'
                    ? '.png'
                    : p.file.type === 'image/webp'
                    ? '.webp'
                    : p.file.type === 'image/gif'
                    ? '.gif'
                    : '.jpg';
                fileToSend = new File([p.file], `careplan_photo_${Date.now()}${extFromMime}`, {
                  type: p.file.type,
                });
              }
              uploadBody.append('images', fileToSend);
              captionsPayload.push(p.caption || '');
            });
            uploadBody.append('captions', JSON.stringify(captionsPayload));

            await fetch(`/api/clients/${encodeURIComponent(savedId)}/care-plan/images`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
              },
              body: uploadBody,
            });
            pendingCarePlanPhotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
            setPendingCarePlanPhotos([]);
          } catch (uploadErr) {
            console.error('Client saved, but failed to upload queued care plan photos:', uploadErr);
          }
        }

        const fullName = `${formData.firstName.trim()} ${formData.lastName.trim()}`.trim();
        if (savedId && fullName) {
          window.dispatchEvent(
            new CustomEvent('client-directory-upsert', {
              detail: { id: String(savedId), name: fullName },
            })
          );
        }

        if (savedId) {
          navigate(`/clients/${savedId}`, { replace: true });
        } else {
          navigate('/clients', { replace: true });
        }
      } else {
        let err: any;
        try {
          err = await res.json();
        } catch {
          err = { error: `Server error: ${res.status}` };
        }
        setErrorMessage(err.error || 'Failed to save client details.');
      }
    } catch (err) {
      console.error('Failed to save client:', err);
      setErrorMessage('Network error while saving client details. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-12 text-[#8B949E] text-sm gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-brand-teal" />
        <span>{isNewMode ? 'Preparing new client form...' : 'Loading client profile...'}</span>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
        <p className="text-red-400 text-sm mb-3">Client record not found.</p>
        <button
          type="button"
          onClick={() => navigate('/clients', { replace: true })}
          className="px-3 py-1.5 bg-brand-navy border border-border-subtle hover:border-brand-blue text-xs text-[#E6EDF3] rounded transition-colors"
        >
          Return to Clients Directory
        </button>
      </div>
    );
  }

  const displayName =
    `${formData.firstName} ${formData.lastName}`.trim() || (isNewMode ? 'Add New Client' : 'Edit Client');

  const selectedCoordinator = careCoordinators.find(
    (cc) => String(cc.id) === String(formData.careCoordinatorId)
  );

  return (
    <div className="w-full h-full min-h-0 flex flex-col">
      {/* Persistent Top Page Header */}
      <div className="shrink-0 bg-brand-navy border border-border-subtle rounded-lg px-4 py-3 mb-3 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Left: Back + Client Identity */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              className="p-1.5 -ml-1 text-[#8B949E] hover:text-white hover:bg-white/[0.05] rounded-md transition-colors shrink-0"
              title={isNewMode ? 'Back to Clients' : 'Back to Client Dashboard'}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <img
              src={getAvatarUrl(formData.avatarUrl)}
              alt={displayName}
              className="w-10 h-10 rounded-full bg-[#151515] border border-white/[0.1] object-cover shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-semibold text-[#E6EDF3] tracking-tight truncate">
                  {displayName}
                </h1>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider border ${
                    isHomeCareFunding
                      ? 'bg-brand-teal/10 text-brand-teal border-brand-teal/30'
                      : 'bg-brand-blue/10 text-brand-blue border-brand-blue/30'
                  }`}
                >
                  {isHomeCareFunding
                    ? `${formData.homeCareSubType || 'HCP'} ${formData.homeCareLevelOrClass || 'Level 1'}`
                    : 'NDIS'}
                </span>
                {selectedCoordinator && (
                  <span className="hidden md:inline-flex px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-500/15 border border-purple-500/30 text-purple-300">
                    Care Coordinator: {selectedCoordinator.first_name} {selectedCoordinator.last_name}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#8B949E] mt-0.5">
                {isNewMode
                  ? 'Create a new client profile, assign services, and configure funding details.'
                  : 'Update client profile, personalised services, and funding configuration.'}
              </p>
            </div>
          </div>

          {/* Right: Unsaved indicator + Cancel + Save */}
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            {isDirty && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-300 bg-amber-500/10 border border-amber-500/25 px-2.5 py-1 rounded">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                Unsaved changes
              </span>
            )}
            <button
              type="button"
              onClick={handleBack}
              disabled={saving}
              className="px-3 py-1.5 text-xs font-medium text-[#8B949E] hover:text-[#E6EDF3] bg-black/30 hover:bg-white/[0.05] border border-border-subtle rounded-md transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleSubmit()}
              disabled={saving}
              className="px-4 py-1.5 bg-brand-blue hover:bg-brand-teal text-white text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 shadow-xs disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{saving ? 'Saving...' : isNewMode ? 'Add Client' : 'Save Changes'}</span>
            </button>
          </div>
        </div>

        {/* Top Navigation Tabs */}
        <div className="flex items-center gap-1 mt-3 pt-2.5 border-t border-white/[0.06] overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('info')}
            className={`px-3.5 py-2 rounded-md text-xs font-medium flex items-center gap-2 transition-colors shrink-0 ${
              activeTab === 'info'
                ? 'bg-brand-teal/15 text-brand-teal border border-brand-teal/40'
                : 'text-[#8B949E] hover:text-[#E6EDF3] hover:bg-white/[0.04] border border-transparent'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Client Info & Contact</span>
            {(fieldErrors.firstName || fieldErrors.lastName) && (
              <span className="w-2 h-2 rounded-full bg-red-400" title="Required fields missing" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('services')}
            className={`px-3.5 py-2 rounded-md text-xs font-medium flex items-center gap-2 transition-colors shrink-0 ${
              activeTab === 'services'
                ? 'bg-brand-teal/15 text-brand-teal border border-brand-teal/40'
                : 'text-[#8B949E] hover:text-[#E6EDF3] hover:bg-white/[0.04] border border-transparent'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Personalised Services</span>
            <span
              className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                activeTab === 'services'
                  ? 'bg-brand-teal/25 text-brand-teal'
                  : 'bg-white/[0.07] text-[#E6EDF3]'
              }`}
            >
              {formData.serviceIds.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('funding')}
            className={`px-3.5 py-2 rounded-md text-xs font-medium flex items-center gap-2 transition-colors shrink-0 ${
              activeTab === 'funding'
                ? 'bg-brand-teal/15 text-brand-teal border border-brand-teal/40'
                : 'text-[#8B949E] hover:text-[#E6EDF3] hover:bg-white/[0.04] border border-transparent'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Budget & Funding</span>
            <span className="text-[10px] text-[#8B949E] font-normal">
              ({isHomeCareFunding ? 'Home Care' : 'NDIS'})
            </span>
          </button>
        </div>
      </div>

      {/* Inline Validation / Error Banner */}
      {errorMessage && (
        <div className="shrink-0 mb-3 px-3.5 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-red-300/70 hover:text-red-200 p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Active Tab Content */}
      <form
        id="client-profile-page-form"
        onSubmit={handleSubmit}
        className="flex-1 min-h-0 flex flex-col"
      >
        {/* TAB 1: CLIENT INFO & CONTACT */}
        {activeTab === 'info' && (
          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1 pb-6">
            <div className="max-w-5xl space-y-4">
              {/* Avatar & Identity Card */}
              <div className="bg-brand-navy border border-border-subtle rounded-lg p-5 space-y-5">
                <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3">
                  <User className="w-4 h-4 text-brand-teal" />
                  <h2 className="text-sm font-semibold text-[#E6EDF3]">Client Information</h2>
                </div>

                {/* Compact Avatar Selector */}
                <div className="bg-[#161B22] border border-white/[0.06] rounded-lg p-3.5">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#8B949E] mb-2.5">
                    Client Avatar
                  </label>
                  <div className="flex items-center gap-4">
                    <img
                      src={getAvatarUrl(formData.avatarUrl)}
                      alt="Selected Avatar"
                      className="w-14 h-14 rounded-full bg-[#151515] border-2 border-brand-teal/50 object-cover shrink-0"
                    />
                    <div className="flex-1 overflow-x-auto custom-scrollbar pb-1.5 pt-1 flex gap-2">
                      {AVATAR_PRESETS.map((url) => (
                        <img
                          key={url}
                          src={url}
                          alt="Avatar preset"
                          className={`w-10 h-10 rounded-full cursor-pointer shrink-0 transition-all object-cover ${
                            formData.avatarUrl === url
                              ? 'ring-2 ring-brand-teal scale-110 opacity-100'
                              : 'opacity-55 hover:opacity-100 hover:scale-105'
                          }`}
                          onClick={() => setFormData((prev) => ({ ...prev, avatarUrl: url }))}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className={LABEL_CLASS}>
                      First Name <span className="text-red-400">*</span>
                    </label>
                    <input
                      ref={firstNameRef}
                      required
                      name="firstName"
                      value={formData.firstName}
                      onChange={handleChange}
                      placeholder="e.g. Marlene"
                      className={`${INPUT_CLASS} ${
                        fieldErrors.firstName ? 'border-red-500/70 focus:border-red-400' : ''
                      }`}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>
                      Last Name <span className="text-red-400">*</span>
                    </label>
                    <input
                      ref={lastNameRef}
                      required
                      name="lastName"
                      value={formData.lastName}
                      onChange={handleChange}
                      placeholder="e.g. Coombs"
                      className={`${INPUT_CLASS} ${
                        fieldErrors.lastName ? 'border-red-500/70 focus:border-red-400' : ''
                      }`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className={LABEL_CLASS}>Date of Birth</label>
                    <CustomDatePicker
                      position="bottom"
                      name="dob"
                      value={formData.dob}
                      onChange={handleChange}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Joined Date</label>
                    <CustomDatePicker
                      position="bottom"
                      name="joinedDate"
                      value={formData.joinedDate}
                      onChange={handleChange}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Care Coordinator</label>
                    <select
                      name="careCoordinatorId"
                      value={formData.careCoordinatorId}
                      onChange={handleChange}
                      className={INPUT_CLASS}
                    >
                      <option value="">-- Unassigned --</option>
                      {careCoordinators.map((cc) => (
                        <option key={cc.id} value={cc.id}>
                          {cc.first_name} {cc.last_name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Client Contact Details Card */}
              <div className="bg-brand-navy border border-border-subtle rounded-lg p-5 space-y-4">
                <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3">
                  <Phone className="w-4 h-4 text-brand-blue" />
                  <h2 className="text-sm font-semibold text-[#E6EDF3]">Client Contact Details</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className={LABEL_CLASS}>
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-zinc-500" />
                        Contact Email
                      </span>
                    </label>
                    <input
                      type="email"
                      name="contactEmail"
                      value={formData.contactEmail}
                      onChange={handleChange}
                      placeholder="client@example.com"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-zinc-500" />
                        Contact Phone
                      </span>
                    </label>
                    <input
                      name="contactPhone"
                      value={formData.contactPhone}
                      onChange={handleChange}
                      placeholder="04XX XXX XXX"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="relative">
                  <label className={LABEL_CLASS}>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                      Residential Address
                    </span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      name="address"
                      value={formData.address}
                      autoComplete="off"
                      onFocus={() => {
                        if (addressSuggestions.length > 0) setShowAddressDropdown(true);
                      }}
                      onBlur={() => {
                        window.setTimeout(() => setShowAddressDropdown(false), 180);
                      }}
                      onChange={(e) => {
                        handleChange(e);
                        triggerAddressSearch(e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (!showAddressDropdown || addressSuggestions.length === 0) return;
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setHighlightedAddressIdx((prev) =>
                            prev < addressSuggestions.length - 1 ? prev + 1 : 0
                          );
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setHighlightedAddressIdx((prev) =>
                            prev > 0 ? prev - 1 : addressSuggestions.length - 1
                          );
                        } else if (e.key === 'Enter' && highlightedAddressIdx >= 0) {
                          e.preventDefault();
                          selectAddressSuggestion(addressSuggestions[highlightedAddressIdx]);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setShowAddressDropdown(false);
                        }
                      }}
                      placeholder="Start typing street address, suburb, state..."
                      className={`${INPUT_CLASS} pr-9`}
                    />
                    <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      {loadingAddressSuggestions ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-teal" />
                      ) : formData.address ? (
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            selectAddressSuggestion('');
                          }}
                          className="text-zinc-500 hover:text-zinc-200 transition-colors p-0.5"
                          title="Clear address"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                  {showAddressDropdown && addressSuggestions.length > 0 && (
                    <div className="absolute z-30 left-0 right-0 mt-1 bg-[#121214] border border-white/[0.12] rounded-lg shadow-xl max-h-56 overflow-y-auto divide-y divide-white/[0.04] custom-scrollbar">
                      {addressSuggestions.map((sug, idx) => (
                        <button
                          key={`${sug}-${idx}`}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            selectAddressSuggestion(sug);
                          }}
                          onMouseEnter={() => setHighlightedAddressIdx(idx)}
                          className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-center gap-2 cursor-pointer ${
                            highlightedAddressIdx === idx
                              ? 'bg-brand-teal/20 text-white'
                              : 'text-zinc-200 hover:bg-brand-teal/15 hover:text-white'
                          }`}
                        >
                          <MapPin className="w-3.5 h-3.5 text-brand-teal shrink-0" />
                          <span className="truncate">{sug}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Representative / Emergency Contact Card */}
              <div className="bg-brand-navy border border-border-subtle rounded-lg p-5 space-y-4">
                <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3">
                  <Users className="w-4 h-4 text-purple-400" />
                  <h2 className="text-sm font-semibold text-[#E6EDF3]">
                    Representative / Emergency Contact
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className={LABEL_CLASS}>Representative Name</label>
                    <input
                      name="representativeName"
                      value={formData.representativeName}
                      onChange={handleChange}
                      placeholder="Full name"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Representative Phone</label>
                    <input
                      name="representativePhone"
                      value={formData.representativePhone}
                      onChange={handleChange}
                      placeholder="Phone number"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Representative Email</label>
                    <input
                      type="email"
                      name="representativeEmail"
                      value={formData.representativeEmail}
                      onChange={handleChange}
                      placeholder="representative@example.com"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              </div>

              {/* Care Plan Notes Card */}
              <div
                onDragEnter={(e) => {
                  if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingCarePlanFiles(true);
                }}
                onDragOver={(e) => {
                  if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isDraggingCarePlanFiles) setIsDraggingCarePlanFiles(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                  setIsDraggingCarePlanFiles(false);
                }}
                onDrop={(e) => {
                  if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return;
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingCarePlanFiles(false);
                  if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
                    carePlanPhotosRef.current?.uploadFiles(e.dataTransfer.files);
                  }
                }}
                onPaste={(e) => carePlanPhotosRef.current?.handlePasteEvent(e)}
                className={`relative bg-brand-navy border rounded-lg p-5 space-y-3 transition-all ${
                  isDraggingCarePlanFiles
                    ? 'border-brand-teal ring-2 ring-brand-teal/50'
                    : 'border-border-subtle'
                }`}
              >
                {isDraggingCarePlanFiles && (
                  <div className="pointer-events-none absolute inset-0 z-20 rounded-lg border-2 border-dashed border-brand-teal bg-[#0d1117]/85 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 p-4 text-center">
                    <div className="w-11 h-11 rounded-full bg-brand-teal/20 border border-brand-teal/50 text-brand-teal flex items-center justify-center">
                      <Upload className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-semibold text-white">
                      Drop photos or files anywhere here to attach to Care Plan
                    </p>
                    <p className="text-xs text-[#8B949E]">
                      Images (JPG, PNG, WebP, GIF) &amp; Documents (PDF, Word, Excel, CSV, TXT) — max 25 MB
                    </p>
                  </div>
                )}

                <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3">
                  <FileText className="w-4 h-4 text-emerald-400" />
                  <h2 className="text-sm font-semibold text-[#E6EDF3]">Care Plan Details / Notes</h2>
                </div>
                <textarea
                  name="carePlanDetails"
                  value={formData.carePlanDetails}
                  onChange={handleChange}
                  rows={5}
                  placeholder="Enter key care preferences, mobility requirements, allergies, or support instructions..."
                  className={INPUT_CLASS}
                />
                <CarePlanPhotosSection
                  ref={carePlanPhotosRef}
                  mode="edit"
                  clientId={isNewMode ? null : id}
                  token={token}
                  images={carePlanImages}
                  onImagesChange={setCarePlanImages}
                  pendingPhotos={pendingCarePlanPhotos}
                  onPendingPhotosChange={setPendingCarePlanPhotos}
                  canEdit={true}
                  externalDropZone={true}
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: PERSONALISED SERVICES */}
        {activeTab === 'services' && (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-4 pb-2">
            {/* Left Panel: Available Services */}
            <div className="bg-brand-navy border border-border-subtle rounded-lg p-4 flex flex-col min-h-0">
              <div className="flex items-start justify-between gap-2 mb-3 shrink-0">
                <div>
                  <h2 className="text-sm font-semibold text-[#E6EDF3]">Available Services</h2>
                  <p className="text-xs text-[#8B949E] mt-0.5">
                    Showing{' '}
                    <span className="text-[#E6EDF3] font-medium">
                      {isHomeCareFunding ? 'Home Care' : 'NDIS'}
                    </span>{' '}
                    services. Select services to make them quick to assign on shifts.
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-white/[0.05] text-[#8B949E] border border-white/[0.06] shrink-0">
                  {filteredAvailableServices.length} shown
                </span>
              </div>

              <div className="relative mb-3 shrink-0">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search services by name or code..."
                  value={serviceSearchQuery}
                  onChange={(e) => setServiceSearchQuery(e.target.value)}
                  className="w-full bg-black/40 border border-white/[0.08] rounded-md pl-9 pr-8 py-2 text-[13px] text-[#E6EDF3] outline-none focus:border-brand-blue transition-colors placeholder-zinc-600"
                />
                {serviceSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setServiceSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1.5 custom-scrollbar">
                {filteredAvailableServices.length === 0 ? (
                  <div className="text-xs text-[#8B949E] p-6 text-center border border-dashed border-white/[0.08] rounded-md">
                    {serviceSearchQuery
                      ? 'No services match your search.'
                      : `No available ${isHomeCareFunding ? 'Home Care' : 'NDIS'} services found.`}
                  </div>
                ) : (
                  filteredAvailableServices.map((service) => {
                    const isSelected = formData.serviceIds.includes(service.id);
                    return (
                      <div
                        key={service.id}
                        onClick={() => toggleService(service.id)}
                        className={`flex items-start p-3 rounded-md cursor-pointer border transition-colors ${
                          isSelected
                            ? 'bg-brand-teal/10 border-brand-teal/50'
                            : 'bg-black/30 border-white/[0.07] hover:border-white/[0.18] hover:bg-white/[0.02]'
                        }`}
                      >
                        <div
                          className={`mt-0.5 flex-shrink-0 w-4 h-4 rounded border flex items-center justify-center mr-3 transition-colors ${
                            isSelected
                              ? 'bg-brand-teal border-brand-teal'
                              : 'border-zinc-600 bg-[#121214]'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3 text-white" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-[13px] font-medium leading-snug ${
                              isSelected ? 'text-brand-teal' : 'text-[#E6EDF3]'
                            }`}
                          >
                            {service.name}
                          </div>
                          {service.code && (
                            <div className="text-[11px] text-[#8B949E] font-mono mt-0.5">
                              Code: {service.code}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Panel: Personalised Services List */}
            <div className="bg-brand-navy border border-border-subtle rounded-lg p-4 flex flex-col min-h-0">
              <div className="flex items-start justify-between gap-2 mb-3 shrink-0">
                <div>
                  <h2 className="text-sm font-semibold text-[#E6EDF3]">
                    Personalised Services List
                  </h2>
                  <p className="text-xs text-[#8B949E] mt-0.5">
                    Services currently assigned to this client.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="bg-brand-teal/15 text-brand-teal border border-brand-teal/30 px-2.5 py-0.5 rounded-full text-xs font-semibold">
                    {formData.serviceIds.length} selected
                  </span>
                  {formData.serviceIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, serviceIds: [] }))}
                      className="text-[11px] text-zinc-400 hover:text-red-400 transition-colors px-1.5 py-0.5 rounded hover:bg-red-500/10"
                    >
                      Clear all
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1.5 custom-scrollbar">
                {selectedServicesList.length === 0 ? (
                  <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center p-6 border border-dashed border-white/[0.08] rounded-md text-[#8B949E]">
                    <Layers className="w-6 h-6 opacity-35 mb-2" />
                    <p className="text-xs font-medium text-zinc-300">No services assigned yet</p>
                    <p className="text-[11px] text-[#8B949E] mt-1 max-w-xs">
                      Click any service on the left panel to add it to this client's personalised list.
                    </p>
                  </div>
                ) : (
                  selectedServicesList.map((service) => (
                    <div
                      key={service.id}
                      className="flex items-start justify-between gap-3 p-3 rounded-md border border-brand-teal/30 bg-brand-teal/[0.06]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-medium text-brand-teal leading-snug">
                          {service.name}
                        </div>
                        {service.code && (
                          <div className="text-[11px] text-[#8B949E] font-mono mt-0.5">
                            Code: {service.code}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleService(service.id)}
                        className="text-zinc-400 hover:text-red-400 transition-colors p-1 rounded-md hover:bg-red-500/10 shrink-0"
                        title="Remove service"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: BUDGET & FUNDING */}
        {activeTab === 'funding' && (
          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1 pb-6">
            <div className="max-w-5xl space-y-4">
              {/* Funding Configuration Card */}
              <div className="bg-brand-navy border border-border-subtle rounded-lg p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
                  <div className="flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-brand-blue" />
                    <h2 className="text-sm font-semibold text-[#E6EDF3]">
                      Funding & Provider Configuration
                    </h2>
                  </div>
                  {!isNewMode && (
                    <button
                      type="button"
                      onClick={() => navigate(`/clients/${id}/budget`, { replace: true })}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-300 border border-emerald-500/30 text-xs font-medium transition-colors self-start sm:self-auto"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      <span>
                        {isHomeCareFunding ? 'Open Quarterly Budget' : 'Open Live NDIS Budget'}
                      </span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className={LABEL_CLASS}>Funding Type</label>
                    <select
                      name="fundingType"
                      value={formData.fundingType}
                      onChange={handleChange}
                      className={INPUT_CLASS}
                    >
                      <option value="NDIS">NDIS</option>
                      <option value="HOME_CARE">Home Care</option>
                    </select>
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>Provider</label>
                    <select
                      name="providerId"
                      value={formData.providerId}
                      onChange={handleChange}
                      className={INPUT_CLASS}
                    >
                      <option value="">No Provider</option>
                      {providers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.company_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {formData.fundingType === 'NDIS' && (
                    <div>
                      <label className={LABEL_CLASS}>NDIS Number</label>
                      <input
                        name="ndisNumber"
                        value={formData.ndisNumber}
                        onChange={handleChange}
                        placeholder="e.g. 430123456"
                        className={INPUT_CLASS}
                      />
                    </div>
                  )}

                  {formData.fundingType === 'HOME_CARE' && (
                    <div>
                      <label className={LABEL_CLASS}>Home Care ID (My Aged Care)</label>
                      <input
                        name="myAgedCareId"
                        value={formData.myAgedCareId}
                        onChange={handleChange}
                        placeholder="e.g. AC12345678"
                        className={INPUT_CLASS}
                      />
                    </div>
                  )}
                </div>

                {formData.fundingType === 'HOME_CARE' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-white/[0.06]">
                    <div>
                      <label className={LABEL_CLASS}>Funding Model</label>
                      <select
                        name="homeCareSubType"
                        value={formData.homeCareSubType}
                        onChange={handleChange}
                        className={INPUT_CLASS}
                      >
                        <option value="HCP">Home Care Package (HCP)</option>
                        <option value="SAH">Support at Home (SaH)</option>
                      </select>
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>
                        {formData.homeCareSubType === 'SAH'
                          ? 'SaH Class Level'
                          : 'HCP Subsidy Level'}
                      </label>
                      <select
                        name="homeCareLevelOrClass"
                        value={formData.homeCareLevelOrClass}
                        onChange={handleChange}
                        className={INPUT_CLASS}
                      >
                        {formData.homeCareSubType === 'SAH' ? (
                          <>
                            <option value="Class 1">Class 1</option>
                            <option value="Class 2">Class 2</option>
                            <option value="Class 3">Class 3</option>
                            <option value="Class 4">Class 4</option>
                            <option value="Class 5">Class 5</option>
                            <option value="Class 6">Class 6</option>
                            <option value="Class 7">Class 7</option>
                            <option value="Class 8">Class 8</option>
                          </>
                        ) : (
                          <>
                            <option value="Level 1">Level 1</option>
                            <option value="Level 2">Level 2</option>
                            <option value="Level 3">Level 3</option>
                            <option value="Level 4">Level 4</option>
                          </>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Care Coordinator Rate (%)</label>
                      <input
                        type="number"
                        step="0.01"
                        name="careCoordinationFee"
                        value={formData.careCoordinationFee}
                        onChange={handleChange}
                        placeholder={String(defaultFeeRates.careCoord)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Service Loading Fee (%)</label>
                      <input
                        type="number"
                        step="0.01"
                        name="managementFee"
                        value={formData.managementFee}
                        onChange={handleChange}
                        placeholder={`Default (${defaultFeeRates.mgmt}%)`}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Home Care Billing & Participant Contribution Card */}
              {formData.fundingType === 'HOME_CARE' ? (
                <div className="bg-brand-navy border border-border-subtle rounded-lg p-5 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-brand-teal" />
                      <h2 className="text-sm font-semibold text-[#E6EDF3]">
                        Billing & Participant Contribution
                      </h2>
                    </div>
                    <span className="text-[11px] font-medium px-2.5 py-0.5 rounded bg-brand-blue/10 text-brand-blue border border-brand-blue/20 self-start sm:self-auto">
                      My Aged Care Support at Home
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className={LABEL_CLASS}>Billing / Contribution Tier</label>
                      <select
                        name="billingTier"
                        value={formData.billingTier}
                        onChange={handleChange}
                        className={INPUT_CLASS}
                      >
                        <option value="Grandfathered">
                          Transitional: Grandfathered (0% Co-pay)
                        </option>
                        <option value="Hybrid">Transitional: Hybrid (Capped Co-pay)</option>
                        <option value="SAH_Full_Pensioner">
                          Support at Home: Full Pensioner (5% / 17.5%)
                        </option>
                        <option value="SAH_Part_Pensioner">
                          Support at Home: Part Pensioner / CSHC (Sliding Scale)
                        </option>
                        <option value="SAH_Self_Funded">
                          Support at Home: Self-Funded (50% / 80%)
                        </option>
                      </select>
                    </div>

                    {formData.billingTier === 'Hybrid' && (
                      <div>
                        <label className={LABEL_CLASS}>Historical Monthly Safety Net Cap ($)</label>
                        <input
                          type="number"
                          step="0.01"
                          name="historicalMonthlyCap"
                          value={formData.historicalMonthlyCap}
                          onChange={handleChange}
                          placeholder="e.g. 250.00"
                          className={INPUT_CLASS}
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <label className="block text-[12px] font-medium text-[#8B949E]">
                          Assessed Independence Co-pay (%)
                        </label>
                        <span className="text-[11px] text-zinc-500">
                          Personal Care, Social, Transport
                        </span>
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        name="assessedIndependencePct"
                        value={formData.assessedIndependencePct}
                        onChange={handleChange}
                        disabled={['Grandfathered', 'SAH_Full_Pensioner', 'SAH_Self_Funded'].includes(
                          formData.billingTier
                        )}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <label className="block text-[12px] font-medium text-[#8B949E]">
                          Assessed Everyday Living Co-pay (%)
                        </label>
                        <span className="text-[11px] text-zinc-500">
                          Cleaning, Gardening, Meals
                        </span>
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        name="assessedEverydayLivingPct"
                        value={formData.assessedEverydayLivingPct}
                        onChange={handleChange}
                        disabled={['Grandfathered', 'SAH_Full_Pensioner', 'SAH_Self_Funded'].includes(
                          formData.billingTier
                        )}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  {/* My Aged Care Statutory Framework Guidance */}
                  <div className="bg-black/30 border border-white/[0.06] rounded-md p-3.5 text-[11px] text-zinc-400 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-zinc-300 font-medium pb-1.5 border-b border-white/[0.05]">
                      <span>My Aged Care Service Categories & Statutory Rules</span>
                      <span className="text-emerald-400 text-[11px]">
                        Clinical Care: 0% Co-pay (100% Commonwealth Funded)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-0.5 text-[11px]">
                      <div className="bg-white/[0.02] p-2.5 rounded border border-white/[0.05]">
                        <span className="font-semibold text-emerald-400 block mb-1">
                          1. Clinical Care (0%)
                        </span>
                        <span>
                          Nursing, allied health, physiotherapy, podiatry. Always 100% government
                          funded.
                        </span>
                      </div>
                      <div className="bg-white/[0.02] p-2.5 rounded border border-white/[0.05]">
                        <span className="font-semibold text-sky-400 block mb-1">
                          2. Independence Supports
                        </span>
                        <span>
                          Full Pensioner: 5% • Part Pensioner: 5%–50% • Self-Funded: 50% •
                          Grandfathered: 0%
                        </span>
                      </div>
                      <div className="bg-white/[0.02] p-2.5 rounded border border-white/[0.05]">
                        <span className="font-semibold text-amber-400 block mb-1">
                          3. Everyday Living
                        </span>
                        <span>
                          Full Pensioner: 17.5% • Part Pensioner: 17.5%–80% • Self-Funded: 80% •
                          Grandfathered: 0%
                        </span>
                      </div>
                    </div>
                    {formData.billingTier === 'Hybrid' && (
                      <p className="text-[11px] text-purple-300 pt-1">
                        <strong>Hybrid Safety Net:</strong> Co-payments apply according to category
                        rates until the client's historical monthly cap is reached, after which
                        services are 100% package covered.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-brand-navy border border-border-subtle rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#E6EDF3]">
                      NDIS Plan & Agreement Budget
                    </h3>
                    <p className="text-xs text-[#8B949E] mt-1 max-w-2xl">
                      {isNewMode
                        ? 'Once you save this client, you can configure NDIS plan dates, category allocations, and live utilisation tracking on their dedicated Budget page.'
                        : 'Manage NDIS agreement dates, funding category allocations, and real-time spend tracking on this client’s Live Budget page.'}
                    </p>
                  </div>
                  {!isNewMode && (
                    <button
                      type="button"
                      onClick={() => navigate(`/clients/${id}/budget`, { replace: true })}
                      className="px-3.5 py-2 rounded-md bg-brand-blue/15 hover:bg-brand-blue/25 border border-brand-blue/40 text-xs font-medium text-[#E6EDF3] inline-flex items-center gap-1.5 transition-colors shrink-0 self-start sm:self-auto"
                    >
                      <Calculator className="w-3.5 h-3.5 text-brand-blue" />
                      <span>Go to Live Budget</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
