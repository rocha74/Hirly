import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useJobs } from '../../hooks/useJobs';
import { useAuth } from '../../hooks/useAuth';
import { useFeedInteractions } from '../../hooks/useFeedInteractions';
import { claimCvNudge, CV_NUDGE_DELAY_MS } from '../../services/feedPrompts';
import { likeJob } from '../../services/likes';
import { computeMatchScore } from '../../utils/matchScore';
import { normalizeTaxonomyText } from '../../constants/taxonomy';
import { JobCard } from '../../components/job/JobCard';
import { JobCardSkeleton } from '../../components/job/JobCardSkeleton';
import { FeedFiltersSheet } from '../../components/filters/FeedFiltersSheet';
import { FeedPromptModal } from '../../components/feed/FeedPromptModal';
import { Toast } from '../../components/common/Toast';
import { Button } from '../../components/common/Button';
import { ui } from '../../theme/styles';
import type { Job, MainStackParamList, UserProfile } from '../../types';
export function FeedScreen({
  navigation,
  demoJobs,
  profileOverride,
  demoLikes = [],
  onOpenJob,
  renderApply,
  onSaveJob,
  onJobsLoaded,
  onProfile,
  active = true,
}: {
  navigation?: NativeStackNavigationProp<MainStackParamList, 'Feed'>;
  demoJobs?: Job[];
  profileOverride?: UserProfile;
  demoLikes?: string[];
  onOpenJob?(job: Job): void;
  renderApply?(job: Job): React.ReactNode;
  onSaveJob?(job: Job): void;
  onJobsLoaded?(jobs: Job[]): void;
  onProfile?(): void;
  active?: boolean;
}) {
  const live = useJobs(),
    interactions = useFeedInteractions(),
    { user, profile: storedProfile } = useAuth();
  const profile = profileOverride || storedProfile;
  const focused = useIsFocused() && active;
  const [mode, setMode] = useState('Todas'),
    [search, setSearch] = useState(''),
    [nudge, setNudge] = useState(false),
    [error, setError] = useState('');
  const jobs = demoJobs || live.jobs;
  useEffect(() => {
    if (!demoJobs) onJobsLoaded?.(live.jobs);
  }, [live.jobs, demoJobs, onJobsLoaded]);
  useEffect(() => {
    if (!focused || !user || profile?.cv || demoJobs) return;
    let current = true;
    const timer = setTimeout(() => {
      void claimCvNudge()
        .then((claimed) => {
          if (current && claimed) setNudge(true);
        })
        .catch(() => undefined);
    }, CV_NUDGE_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [focused, user?.uid, !!profile?.cv, !!demoJobs]);
  const filtered = jobs
    .filter(
      (job) =>
        (mode === 'Todas' || job.type === mode || job.workMode === mode) &&
        normalizeTaxonomyText(`${job.title} ${job.company} ${job.area || ''}`).includes(
          normalizeTaxonomyText(search),
        ) &&
        !interactions.explicitlyRejectedIds.has(job.id),
    )
    .sort(
      (a, b) =>
        computeMatchScore(b, profile || {}).score - computeMatchScore(a, profile || {}).score,
    );
  return (
    <View>
      <Text style={ui.body}>
        {demoJobs
          ? 'Exemplos fictícios para explorar. Nenhum envio real.'
          : 'Vagas aprovadas e verificadas recentemente.'}
      </Text>
      <FeedFiltersSheet mode={mode} onMode={setMode} search={search} onSearch={setSearch} />
      <Button
        label="Atualizar vagas"
        secondary
        onPress={() => {
          if (!demoJobs) void live.refetch();
        }}
      />
      <FeedPromptModal
        visible={nudge}
        onClose={() => setNudge(false)}
        onContinue={() => {
          setNudge(false);
          if (onProfile) onProfile();
          else navigation?.navigate('Profile');
        }}
      />
      <Toast message={error || (!demoJobs ? live.error || live.refreshError : null)} />
      {!demoJobs && live.loading && !jobs.length && <JobCardSkeleton />}
      {filtered.map((job) => (
        <JobCard
          key={job.id}
          job={job}
          applyAction={renderApply?.(job)}
          profile={profile || {}}
          saved={demoJobs ? demoLikes.includes(job.id) : interactions.likedIds.has(job.id)}
          onOpen={() =>
            onOpenJob ? onOpenJob(job) : navigation?.navigate('JobDetail', { jobId: job.id, job })
          }
          onSave={() => {
            if (onSaveJob) onSaveJob(job);
            else
              void likeJob(job, !interactions.likedIds.has(job.id)).catch(() =>
                setError('Não foi possível salvar esta vaga.'),
              );
          }}
        />
      ))}
      {!filtered.length && !live.loading && (
        <Text style={ui.body}>
          Nenhuma vaga corresponde à sua busca. Ajuste os filtros ou tente atualizar.
        </Text>
      )}
      {!demoJobs && live.loadMoreError && (
        <>
          <Text style={ui.error}>{live.loadMoreError}</Text>
          <Button label="Tentar novamente" onPress={() => void live.loadMore()} />
        </>
      )}
      {!demoJobs && !live.endReached && !live.loadMoreError && (
        <Button
          label={live.loadingMore ? 'Carregando mais vagas…' : 'Carregar mais vagas'}
          disabled={live.loadingMore}
          onPress={() => void live.loadMore()}
        />
      )}
    </View>
  );
}
