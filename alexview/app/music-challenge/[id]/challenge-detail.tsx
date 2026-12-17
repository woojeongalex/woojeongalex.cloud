"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  ArrowRight,
  Mic,
  SlidersHorizontal,
  Sparkles,
  Square,
  Upload,
} from "lucide-react"
import { ChallengeRankingSection } from "@/components/music/challenge-ranking"
import { useAsyncAction } from "@/hooks/use-async-action"
import { useMicRecording } from "@/hooks/use-mic-recording"
import { useUserSession } from "@/hooks/use-user-session"
import { blobToWav } from "@/lib/audio-wav"
import {
  CHALLENGE_TYPE_LABEL,
  INSTRUMENT_LABEL,
  MEDIA_TYPE_LABEL,
  fetchChallenge,
  fetchChart,
  submitChallenge,
  type Challenge,
  type Chart,
  type Evaluation,
  type MediaType,
} from "@/lib/music-challenge-api"
import { toUserFacingMessage, UI_ERRORS } from "@/lib/user-facing-error"

const MEDIA_TYPES: MediaType[] = ["audio", "video"]

const ACCEPT: Record<MediaType, string> = {
  audio: "audio/*",
  video: "video/*",
}

type SubmitMode = "record" | "upload"

const SUBMIT_MODES: SubmitMode[] = ["record", "upload"]

const SUBMIT_MODE_LABEL: Record<SubmitMode, string> = {
  record: "바로 녹음하기",
  upload: "파일 올리기",
}

type ChallengeDetailProps = {
  challengeId: number
}

export function ChallengeDetail({ challengeId }: ChallengeDetailProps) {
  const user = useUserSession()
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const [chart, setChart] = useState<Chart | null>(null)
  // 악보 조회가 끝났는지. 끝나기 전에 "준비 중" 안내가 깜빡이지 않게 한다.
  const [chartChecked, setChartChecked] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [mediaType, setMediaType] = useState<MediaType>("audio")
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null)
  const [submitMode, setSubmitMode] = useState<SubmitMode>("record")
  const [recordedWav, setRecordedWav] = useState<Blob | null>(null)
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null)
  const [micError, setMicError] = useState<string | null>(null)
  const { loading: submitting, error: submitError, run } = useAsyncAction()
  const mic = useMicRecording()

  // 노래방 악보는 있으면 좋은 부가 정보라, 실패해도 챌린지 화면은 그대로 보여 준다.
  useEffect(() => {
    let alive = true
    fetchChart(challengeId)
      .then((c) => {
        if (alive) setChart(c)
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setChartChecked(true)
      })
    return () => {
      alive = false
    }
  }, [challengeId])

  // 미리듣기용 object URL 은 새 녹음마다 교체하고 언마운트 때 해제한다.
  useEffect(() => {
    if (!recordedWav) {
      setRecordedUrl(null)
      return
    }
    const url = URL.createObjectURL(recordedWav)
    setRecordedUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [recordedWav])

  useEffect(() => {
    let alive = true
    fetchChallenge(challengeId)
      .then((data) => {
        if (alive) setChallenge(data)
      })
      .catch((e) => {
        if (alive) setLoadError(toUserFacingMessage(e, UI_ERRORS.challengeLoadFailed))
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [challengeId])

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const file = formData.get("media_file")

    if (!(file instanceof File) || file.size === 0) return

    setEvaluation(null)
    await run(
      () => submitChallenge({ challengeId, mediaType, file }),
      {
        fallbackError: UI_ERRORS.challengeSubmitFailed,
        onSuccess: (result) => setEvaluation(result),
      }
    )
  }

  const handleStartRecording = async () => {
    setMicError(null)
    setRecordedWav(null)
    setEvaluation(null)
    const ok = await mic.start()
    if (!ok) setMicError(UI_ERRORS.micStartFailed)
  }

  const handleStopRecording = () => {
    void mic.stop(async (_sec, recorded) => {
      // 브라우저는 webm/mp4 로만 녹음하는데 백엔드는 그걸 디코딩하지 못한다.
      // WAV 로 바꿔 보내야 음정·박자 지표가 나온다.
      const wav = await blobToWav(recorded)
      if (!wav) {
        setMicError(UI_ERRORS.challengeSubmitFailed)
        return
      }
      setRecordedWav(wav)
    })
  }

  const handleSubmitRecording = async () => {
    if (!recordedWav) return
    const file = new File([recordedWav], "recording.wav", { type: "audio/wav" })
    setEvaluation(null)
    await run(() => submitChallenge({ challengeId, mediaType: "audio", file }), {
      fallbackError: UI_ERRORS.challengeSubmitFailed,
      onSuccess: (result) => setEvaluation(result),
    })
  }

  return (
    <main className="min-h-[calc(100vh-4rem)] min-w-0 overflow-x-hidden bg-background text-foreground">
      <div className="mx-auto max-w-4xl px-4 py-10 md:py-14">
        <Link
          href="/music-challenge"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          챌린지 목록
        </Link>

        {loading && (
          <div className="mt-8 space-y-4" role="status">
            <span className="sr-only">챌린지를 불러오는 중입니다.</span>
            <div className="h-10 w-2/3 animate-pulse rounded-xl bg-muted/50" />
            <div className="h-32 animate-pulse rounded-3xl bg-muted/40" />
          </div>
        )}

        {!loading && loadError && (
          <p
            role="status"
            className="mt-8 rounded-2xl border border-border bg-muted/40 px-5 py-6 text-sm text-muted-foreground"
          >
            {loadError}
          </p>
        )}

        {!loading && !loadError && challenge && (
          <>
            {/* 챌린지 정보 */}
            <header className="mt-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="rounded-full border border-neon-cyan/50 bg-neon-cyan/10 px-3 py-1 font-orbitron text-xs font-bold tracking-[0.15em] text-neon-cyan">
                  {CHALLENGE_TYPE_LABEL[challenge.challenge_type] ??
                    challenge.challenge_type}
                </span>
                {user?.role === "admin" && (
                  <Link
                    href={`/music-challenge/${challengeId}/studio`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-neon-cyan/60 px-4 py-2 text-sm font-medium text-neon-cyan transition-colors hover:bg-neon-cyan/10"
                  >
                    <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                    악보 스튜디오
                  </Link>
                )}
              </div>
              <h1 className="neon-text mt-4 font-display text-4xl leading-tight text-white sm:text-5xl">
                {challenge.title}
              </h1>
              <p className="mt-4 text-base leading-8 text-foreground/85">
                {challenge.description}
              </p>
            </header>

            {/* AI 음악 재생 */}
            <section className="mt-8 rounded-3xl border border-border bg-card p-6">
              <h2 className="font-orbitron text-xs font-bold tracking-[0.25em] text-neon-cyan">AI 생성 음악</h2>
              {challenge.music_url ? (
                <audio
                  className="mt-4 w-full [color-scheme:dark]"
                  controls
                  preload="none"
                  src={challenge.music_url}
                >
                  브라우저가 오디오 재생을 지원하지 않습니다.
                </audio>
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">
                  등록된 음원이 없습니다.
                </p>
              )}
            </section>

            {chart?.status === "ready" && chart.notes.length > 0 && (
              <section className="relative mt-6 overflow-hidden rounded-3xl border border-neon-pink/40 bg-night-900 p-6 text-white shadow-[0_0_40px_-16px_#ff2e97]">
                <p className="font-orbitron text-xs font-bold tracking-[0.25em] text-neon-pink">
                  {chart.melody_source === "instrument" ? "연주 모드" : "노래방 모드"}
                </p>
                <h2 className="mt-2 font-display text-2xl text-white">
                  음표를 따라 {chart.melody_source === "instrument" ? "연주" : "노래"}하고
                  실시간으로 채점받기
                </h2>
                <p className="mt-2 text-sm leading-6 text-foreground/80">
                  반주에 맞춰 흘러오는 음표에 {chart.melody_source === "instrument" ? "음을 맞추면" : "목소리를 맞추면"}
                  음정·박자가 바로 판정되고, 끝나면 랭킹에 올라갑니다.
                  {chart.melody_source === "instrument" && chart.instrument
                    ? ` 멜로디 악기: ${INSTRUMENT_LABEL[chart.instrument]}.`
                    : ""}
                </p>
                <Link
                  href={`/music-challenge/${challengeId}/play`}
                  className="mt-5 inline-flex items-center gap-2 glow-button rounded-full bg-primary px-6 py-3 text-sm font-bold text-primary-foreground"
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  {chart.melody_source === "instrument" ? "연주 모드로 도전" : "노래방 모드로 도전"}
                </Link>
              </section>
            )}

            {chartChecked && !(chart?.status === "ready" && chart.notes.length > 0) && (
              <section className="mt-6 rounded-3xl border border-dashed border-border bg-card/70 p-6">
                <p className="font-orbitron text-xs font-bold tracking-[0.25em] text-muted-foreground">
                  노래방 모드 준비 중
                </p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  이 곡은 음표를 따라 부르는 노래방 악보를 아직 만들고 있습니다. 지금은
                  아래에서 녹음하거나 파일을 올리면 AI 채점을 받을 수 있습니다.
                </p>
              </section>
            )}

            {chart?.status === "ready" && chart.notes.length > 0 && (
              <ChallengeRankingSection challengeId={challengeId} />
            )}

            {/* 제출 폼 */}
            <section className="mt-6 rounded-3xl border border-border bg-card p-6">
              <h2 className="font-display text-xl text-white">내 챌린지 제출</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                바로 불러서 녹음하거나, 준비한 파일을 올리면 AI가 채점합니다.
              </p>

              <div className="mt-6 flex gap-2">
                {SUBMIT_MODES.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={submitMode === mode}
                    onClick={() => {
                      setSubmitMode(mode)
                      mic.reset()
                      setRecordedWav(null)
                    }}
                    className={`rounded-full border px-4 py-2 text-sm transition-colors ${
                      submitMode === mode
                        ? "border-neon-pink bg-neon-pink/15 text-neon-pink shadow-[0_0_14px_-4px_#ff2e97]"
                        : "border-border bg-background text-muted-foreground hover:bg-accent"
                    }`}
                  >
                    {SUBMIT_MODE_LABEL[mode]}
                  </button>
                ))}
              </div>

              {submitMode === "record" ? (
                <div className="mt-6 space-y-5">
                  <p className="rounded-2xl border border-border bg-muted/40 px-4 py-3 text-sm leading-6 text-muted-foreground">
                    위의 AI 음악을 재생해 들으면서 따라 부르세요. 스피커로 들으면
                    원곡이 함께 녹음되니 <strong>이어폰 사용을 권장</strong>합니다.
                  </p>

                  {mic.recording === "recording" ? (
                    <button
                      type="button"
                      onClick={handleStopRecording}
                      className="inline-flex items-center gap-2 rounded-full border border-neon-pink bg-neon-pink/15 px-6 py-3.5 text-sm font-semibold text-neon-pink shadow-[0_0_18px_-4px_#ff2e97]"
                    >
                      <Square className="h-4 w-4" aria-hidden="true" />
                      녹음 중지
                      <span className="ml-1 h-2 w-2 animate-pulse rounded-full bg-neon-pink" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStartRecording}
                      className="inline-flex items-center gap-2 rounded-full border border-neon-cyan/60 px-6 py-3.5 text-sm font-medium text-neon-cyan transition-colors hover:bg-neon-cyan/10"
                    >
                      <Mic className="h-4 w-4" aria-hidden="true" />
                      {mic.recording === "done" ? "다시 녹음하기" : "녹음 시작"}
                    </button>
                  )}

                  {micError && (
                    <p role="status" className="text-sm text-muted-foreground">
                      {micError}
                    </p>
                  )}

                  {recordedWav && (
                    <div className="rounded-2xl border border-border bg-night-950 p-4">
                      <p className="text-sm font-medium">
                        녹음 완료 · {mic.durationSec}초
                      </p>
                      <audio
                        className="mt-3 w-full [color-scheme:dark]"
                        controls
                        src={recordedUrl ?? undefined}
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleSubmitRecording}
                    disabled={submitting || !recordedWav}
                    className="inline-flex items-center justify-center gap-2 glow-button rounded-full bg-primary px-6 py-3.5 text-sm font-bold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    {submitting ? "AI가 채점하는 중…" : "제출하고 채점받기"}
                  </button>

                  {submitError && (
                    <p role="status" className="text-sm text-muted-foreground">
                      {submitError}
                    </p>
                  )}
                </div>
              ) : (
                <form className="mt-6 space-y-6" onSubmit={handleSubmit}>
                  <fieldset>
                    <legend className="text-sm font-medium">제출 형식</legend>
                    <div className="mt-3 flex gap-2">
                      {MEDIA_TYPES.map((type) => (
                        <button
                          key={type}
                          type="button"
                          aria-pressed={mediaType === type}
                          onClick={() => setMediaType(type)}
                          className={`rounded-full border px-4 py-2 text-sm transition-colors ${
                            mediaType === type
                              ? "border-neon-pink bg-neon-pink/15 text-neon-pink shadow-[0_0_14px_-4px_#ff2e97]"
                              : "border-border bg-background text-muted-foreground hover:bg-accent"
                          }`}
                        >
                          {MEDIA_TYPE_LABEL[type]}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  <div>
                    <label htmlFor="media_file" className="text-sm font-medium">
                      파일 선택
                    </label>
                    <input
                      id="media_file"
                      name="media_file"
                      type="file"
                      required
                      accept={ACCEPT[mediaType]}
                      className="mt-3 block w-full cursor-pointer rounded-xl border border-border bg-background px-4 py-3 text-sm text-muted-foreground file:mr-4 file:rounded-full file:border-0 file:bg-neon-cyan/15 file:px-4 file:py-2 file:text-sm file:font-medium file:text-neon-cyan"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-2 glow-button rounded-full bg-primary px-6 py-3.5 text-sm font-bold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    {submitting ? "AI가 채점하는 중…" : "제출하고 채점받기"}
                  </button>

                  {submitError && (
                    <p role="status" className="text-sm text-muted-foreground">
                      {submitError}
                    </p>
                  )}
                </form>
              )}
            </section>

            {/* 평가 결과 */}
            {evaluation && (
              <section
                className="mt-6 rounded-3xl border border-neon-pink/40 bg-card p-6 shadow-[0_0_40px_-18px_#ff2e97] animate-in fade-in slide-in-from-bottom-6 duration-700"
                role="status"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-neon-yellow" aria-hidden="true" />
                  <h2 className="font-display text-xl text-white">AI 채점 결과</h2>
                </div>

                <div className="mt-6 flex items-baseline gap-2">
                  <span className="neon-text font-orbitron text-5xl font-black text-white">
                    {evaluation.score}
                  </span>
                  <span className="text-sm text-muted-foreground">/ 100</span>
                </div>
                <div
                  className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted"
                  role="presentation"
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-neon-pink to-neon-cyan transition-all"
                    style={{
                      width: `${Math.min(100, Math.max(0, evaluation.score))}%`,
                    }}
                  />
                </div>

                {(evaluation.pitch_score !== null ||
                  evaluation.rhythm_score !== null) && (
                  <div className="mt-8 grid gap-4 sm:grid-cols-2">
                    <MetricBar
                      label="음정 안정성"
                      value={evaluation.pitch_score}
                    />
                    <MetricBar
                      label="박자 일관성"
                      value={evaluation.rhythm_score}
                    />
                  </div>
                )}

                {evaluation.tempo !== null && evaluation.tempo > 0 && (
                  <p className="mt-4 font-orbitron text-xs text-neon-cyan">
                    측정 템포 {evaluation.tempo.toFixed(1)} BPM
                  </p>
                )}

                <p className="mt-6 whitespace-pre-line text-sm leading-7 text-foreground/85">
                  {evaluation.feedback}
                </p>

                {evaluation.next_challenge_id !== null && (
                  <Link
                    href={`/music-challenge/${evaluation.next_challenge_id}`}
                    className="mt-6 inline-flex items-center gap-2 rounded-full border border-neon-cyan/60 px-5 py-3 text-sm font-medium text-neon-cyan transition-colors hover:bg-neon-cyan/10"
                  >
                    추천받은 다음 챌린지
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  )
}

type MetricBarProps = {
  label: string
  value: number | null
}

/**
 * 신호 분석으로 측정한 객관 지표. 종합 점수(AI 판단)와 달리 같은 파일이면
 * 항상 같은 값이 나오므로, 사용자가 연습 효과를 비교할 수 있는 기준이 된다.
 */
function MetricBar({ label, value }: MetricBarProps) {
  if (value === null) return null
  const clamped = Math.min(100, Math.max(0, value))
  return (
    <div className="rounded-2xl border border-border bg-night-950 p-4">
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-muted-foreground">{label}</span>
        <span className="font-orbitron text-lg font-bold text-neon-cyan">{clamped}</span>
      </div>
      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-gradient-to-r from-neon-pink to-neon-cyan transition-all"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  )
}
