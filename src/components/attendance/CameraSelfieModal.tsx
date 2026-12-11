import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, Check, HelpCircle, MapPin, RefreshCw, Shield, X } from 'lucide-react';
import { captureAndCompressSelfie, CapturedSelfieResult } from '../../lib/camera';
import { evaluateGeoFence, GeoFenceEvaluation, runAntiSpoofChecks } from '../../lib/geo';
import { AttendanceRecord, CampusLocation, CollegeSettings, Employee } from '../../types/hr';

interface CameraSelfieModalProps {
  open: boolean;
  action: 'check_in' | 'check_out';
  employee: Employee;
  campuses: CampusLocation[];
  settings: CollegeSettings;
  recentAttendance: AttendanceRecord[];
  onClose: () => void;
  onSubmit: (payload: {
    selfie: CapturedSelfieResult;
    latitude: number;
    longitude: number;
    accuracy: number;
    geoEval: GeoFenceEvaluation;
    flags: string[];
    outsideReason?: string;
    serverIso: string;
    ipAddress: string;
  }) => void;
}

const CONSENT_KEY = 'collegehr_privacy_consent_v1';

export const CameraSelfieModal: React.FC<CameraSelfieModalProps> = ({
  open,
  action,
  employee,
  campuses,
  settings,
  recentAttendance,
  onClose,
  onSubmit,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [consentGiven, setConsentGiven] = useState<boolean>(() => localStorage.getItem(CONSENT_KEY) === 'accepted');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [geoEval, setGeoEval] = useState<GeoFenceEvaluation | null>(null);
  const [captured, setCaptured] = useState<CapturedSelfieResult | null>(null);
  const [outsideReason, setOutsideReason] = useState('');
  const [antiSpoofError, setAntiSpoofError] = useState<string | null>(null);
  const [flags, setFlags] = useState<string[]>([]);
  const [serverTime, setServerTime] = useState<{ iso: string; ip: string }>({
    iso: new Date().toISOString(),
    ip: 'offline',
  });
  const [capturing, setCapturing] = useState(false);

  const activeCampuses = campuses.filter((c) => c.isActive);
  const hasCampusConfigured = activeCampuses.length > 0;

  // Fetch authoritative server time & IP
  useEffect(() => {
    if (!open) return;
    fetch('/api/server-time')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.iso) setServerTime({ iso: data.iso, ip: data.ip ?? 'unknown' });
      })
      .catch(() => {
        // Offline fallback uses device UTC ISO flagged as offline
      });
  }, [open]);

  const startCamera = useCallback(async () => {
    try {
      setCameraError(null);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Camera permission denied';
      setCameraError(msg);
    }
  }, []);

  const fetchLocation = useCallback(
    (highAccuracy = true) => {
      if (!('geolocation' in navigator)) {
        setGpsError('Geolocation is not supported by this browser.');
        return;
      }
      setGpsError(null);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const next = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy),
          };
          setCoords(next);
          setGeoEval(evaluateGeoFence(next.lat, next.lng, campuses));
        },
        (err) => {
          if (highAccuracy && (err.code === err.TIMEOUT || err.code === err.POSITION_UNAVAILABLE)) {
            fetchLocation(false);
            return;
          }
          setGpsError(err.message || 'Location permission denied');
        },
        {
          enableHighAccuracy: highAccuracy,
          timeout: highAccuracy ? 8000 : 12000,
          maximumAge: highAccuracy ? 0 : 30000,
        }
      );
    },
    [campuses]
  );

  // Start front camera and GPS once privacy consent is accepted
  useEffect(() => {
    if (!open || !consentGiven) return;
    startCamera();
    fetchLocation(true);

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [open, consentGiven, startCamera, fetchLocation]);

  if (!open) return null;

  const acceptConsent = () => {
    localStorage.setItem(CONSENT_KEY, 'accepted');
    setConsentGiven(true);
  };

  const handleCapture = async () => {
    if (!hasCampusConfigured) {
      setAntiSpoofError('No campus geo-fence is configured yet. Ask your Principal or HR Admin to add one in Settings & Audit.');
      return;
    }
    if (!coords) {
      setGpsError('Waiting for GPS lock before capturing watermarked selfie.');
      return;
    }
    if (!videoRef.current || videoRef.current.readyState < 2 || cameraError) {
      setAntiSpoofError('Live front camera feed is required to capture attendance selfie.');
      return;
    }

    setCapturing(true);
    setAntiSpoofError(null);
    try {
      const result = await captureAndCompressSelfie({
        videoElement: videoRef.current,
        employeeName: employee.fullName,
        employeeCode: employee.employeeCode,
        latitude: coords.lat,
        longitude: coords.lng,
        timestampIso: serverTime.iso,
      });

      const check = runAntiSpoofChecks({
        lat: coords.lat,
        lng: coords.lng,
        accuracy: coords.accuracy,
        maxAccuracyAllowed: settings.maxGpsAccuracyM,
        recentEmployeeAttendance: recentAttendance,
        faceMatchScore: result.faceMatchScore,
      });

      if (check.rejectedReason) {
        setAntiSpoofError(check.rejectedReason);
        setCaptured(null);
      } else {
        setFlags(check.flags);
        setCaptured(result);
      }
    } finally {
      setCapturing(false);
    }
  };

  const handleConfirmSubmit = () => {
    if (!captured || !coords || !geoEval || !hasCampusConfigured) return;
    if (!geoEval.withinFence && !geoEval.allowOutsideRequest) return;
    if (!geoEval.withinFence && geoEval.allowOutsideRequest && outsideReason.trim().length < 5) {
      setAntiSpoofError('Please enter a reason (min 5 characters) for outside-campus attendance approval.');
      return;
    }

    onSubmit({
      selfie: captured,
      latitude: coords.lat,
      longitude: coords.lng,
      accuracy: coords.accuracy,
      geoEval,
      flags,
      outsideReason: !geoEval.withinFence ? outsideReason.trim() : undefined,
      serverIso: serverTime.iso,
      ipAddress: serverTime.ip,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/70 backdrop-blur-xs sm:p-4">
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white dark:bg-zinc-900 px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-stone-100">
              {action === 'check_in' ? 'Campus Check-In Verification' : 'Campus Check-Out Verification'}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {employee.fullName} · {employee.employeeCode}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!hasCampusConfigured && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                No campus geo-fence is configured yet. Ask your Principal or HR Admin to add a campus location in Settings &amp; Audit before marking attendance.
              </span>
            </div>
          )}

          {!consentGiven ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-stone-100">
                  <Shield className="w-4 h-4 text-zinc-900 dark:text-stone-100" />
                  <span>Camera &amp; Location Privacy Notice</span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  To prevent proxy attendance and comply with university muster rules, edukHR captures:
                </p>
                <ul className="text-xs text-zinc-600 dark:text-zinc-300 list-disc pl-4 space-y-1">
                  <li>One front-camera selfie compressed under 150 KB and stored in a private encrypted bucket.</li>
                  <li>One-time GPS coordinates during check-in/out to verify campus geo-fence ({activeCampuses[0]?.radiusMeters ?? 150}m radius).</li>
                  <li>Server timestamp, device metadata, and face-match score for audit compliance.</li>
                </ul>
              </div>
              <button
                onClick={acceptConsent}
                className="w-full min-h-[44px] rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-sm font-medium transition-colors"
              >
                Agree &amp; Enable Camera + GPS
              </button>
            </div>
          ) : (
            <>
              {/* Camera Preview or Captured Watermarked Photo */}
              <div className="relative rounded-xl overflow-hidden bg-zinc-950 aspect-[4/3] flex items-center justify-center">
                {captured ? (
                  <img src={captured.dataUrl} alt="Watermarked Attendance Selfie" className="w-full h-full object-cover" />
                ) : cameraError ? (
                  <div className="p-5 text-center text-[#F4F2F0] space-y-3">
                    <HelpCircle className="w-8 h-8 text-amber-400 mx-auto" />
                    <div className="text-sm font-semibold">Camera Permission Blocked</div>
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      1. Tap the lock/camera icon in your browser address bar.<br />
                      2. Set <strong>Camera</strong> permission to <strong>Allow</strong>.<br />
                      3. Tap Retry Camera below.
                    </p>
                    <button
                      type="button"
                      onClick={startCamera}
                      className="px-3.5 py-2 rounded-xl bg-[#F4F2F0] hover:bg-white text-[#0A0A0C] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Retry Camera
                    </button>
                  </div>
                ) : (
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="w-full h-full object-cover -scale-x-100"
                  />
                )}
              </div>

              {/* GPS & Geo-fence Status */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    <MapPin className="w-4 h-4 text-zinc-900 dark:text-stone-100" />
                    <span>GPS &amp; Campus Geo-Fence</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {coords && (
                      <span
                        className={`text-[11px] font-mono-nums ${
                          coords.accuracy > settings.maxGpsAccuracyM
                            ? 'text-amber-600 dark:text-amber-400 font-medium'
                            : 'text-zinc-500'
                        }`}
                      >
                        Accuracy: {coords.accuracy}m
                        {coords.accuracy > settings.maxGpsAccuracyM ? ' (Low GPS — Flagged)' : ''}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => fetchLocation(true)}
                      className="text-[11px] font-medium text-zinc-900 dark:text-stone-100 hover:underline inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" /> Retry GPS
                    </button>
                  </div>
                </div>

                {gpsError ? (
                  <div className="text-xs text-rose-600 dark:text-rose-400 space-y-1.5">
                    <p><strong>Location Access Denied:</strong> {gpsError}</p>
                    <p className="text-zinc-500 dark:text-zinc-400">
                      Enable Location Services in your device settings and browser site permissions, then tap Retry GPS.
                    </p>
                  </div>
                ) : coords && geoEval ? (
                  <div className="text-xs space-y-1">
                    <div className="font-mono-nums text-zinc-600 dark:text-zinc-300">
                      {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                      {geoEval.nearestCampus ? ` · ${geoEval.distanceMeters}m from ${geoEval.nearestCampus.name}` : ''}
                    </div>
                    {!hasCampusConfigured ? (
                      <div className="text-amber-700 dark:text-amber-400 font-medium">
                        No active campus geo-fence configured.
                      </div>
                    ) : geoEval.withinFence ? (
                      <div className="text-emerald-700 dark:text-emerald-400 font-medium">
                        Verified inside campus geo-fence ({geoEval.nearestCampus?.radiusMeters}m limit)
                      </div>
                    ) : (
                      <div className="text-amber-700 dark:text-amber-400 font-medium">
                        You are outside campus ({geoEval.distanceMeters}m away).{' '}
                        {geoEval.allowOutsideRequest
                          ? 'Submit with reason for Principal/HR approval queue.'
                          : 'Attendance blocked outside campus.'}
                      </div>
                    )}
                    {coords.accuracy > settings.maxGpsAccuracyM && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-400">
                        Low GPS accuracy (&plusmn;{coords.accuracy}m &gt; {settings.maxGpsAccuracyM}m threshold). Selfie capture is allowed and will be flagged for audit.
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-zinc-500">Acquiring GPS fix (high-accuracy with indoor fallback)...</div>
                )}
              </div>

              {hasCampusConfigured && geoEval && !geoEval.withinFence && geoEval.allowOutsideRequest && (
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Outside-Campus Duty Reason (Required for Approval Queue)
                  </label>
                  <input
                    type="text"
                    value={outsideReason}
                    onChange={(e) => setOutsideReason(e.target.value)}
                    placeholder="Enter official duty or visit reason"
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-stone-200"
                  />
                </div>
              )}

              {antiSpoofError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{antiSpoofError}</span>
                </div>
              )}

              {captured && (
                <div className="space-y-1.5 px-1">
                  <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-300">
                    <span>Compressed: <strong className="font-mono-nums">{captured.sizeKb} KB</strong> (&le; 150 KB)</span>
                    <span>
                      Face Match: <strong className={`font-mono-nums ${captured.faceMatchScore < 72 ? 'text-rose-600' : 'text-emerald-700 dark:text-emerald-400'}`}>
                        {captured.faceMatchScore}% {captured.faceMatchScore < 72 ? '(Suspicious)' : '(Verified)'}
                      </strong>
                    </span>
                  </div>
                  {flags.includes('LOW_GPS_ACCURACY') && coords && (
                    <div className="text-[11px] text-amber-700 dark:text-amber-400">
                      Audit flag attached: Low GPS Accuracy (&plusmn;{coords.accuracy}m).
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-3 pt-1">
                {!captured ? (
                  <button
                    type="button"
                    disabled={!coords || !hasCampusConfigured || Boolean(cameraError) || capturing}
                    onClick={handleCapture}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 disabled:opacity-50 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-sm font-medium transition-colors"
                  >
                    <Camera className="w-4 h-4" />
                    {capturing ? 'Compressing & Watermarking...' : 'Capture Watermarked Selfie'}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setCaptured(null)}
                      className="min-h-[44px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Retake
                    </button>
                    <button
                      type="button"
                      disabled={!hasCampusConfigured || (!geoEval?.withinFence && !geoEval?.allowOutsideRequest)}
                      onClick={handleConfirmSubmit}
                      className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A0A0C] hover:bg-zinc-800 disabled:opacity-50 text-[#F4F2F0] dark:bg-[#F4F2F0] dark:hover:bg-white dark:text-[#0A0A0C] text-sm font-medium transition-colors"
                    >
                      <Check className="w-4 h-4" />
                      Confirm {action === 'check_in' ? 'Check-In' : 'Check-Out'}
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
