import { SEVERITY } from '../severity.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function checkRepoAge(repoData) {
  const createdAt = new Date(repoData.created_at);
  const ageDays = Math.floor((Date.now() - createdAt.getTime()) / MS_PER_DAY);

  if (ageDays < 7) {
    return {
      id: 'repo-age',
      severity: SEVERITY.RED,
      message: `Repo is only ${ageDays} day(s) old (created ${createdAt.toDateString()}).`,
    };
  }
  if (ageDays < 30) {
    return {
      id: 'repo-age',
      severity: SEVERITY.YELLOW,
      message: `Repo is ${ageDays} days old (created ${createdAt.toDateString()}) - less than a month.`,
    };
  }
  return {
    id: 'repo-age',
    severity: SEVERITY.INFO,
    message: `Repo is ${ageDays} days old (created ${createdAt.toDateString()}).`,
  };
}

export function checkPopularity(repoData) {
  const stars = repoData.stargazers_count;
  const forks = repoData.forks_count;

  if (stars === 0 && forks === 0) {
    return {
      id: 'popularity',
      severity: SEVERITY.YELLOW,
      message: `Repo has 0 stars and 0 forks.`,
    };
  }
  return {
    id: 'popularity',
    severity: SEVERITY.INFO,
    message: `Repo has ${stars} star(s) and ${forks} fork(s).`,
  };
}

export function checkCommitActivity(commits) {
  const count = commits.length;
  const label = count >= 100 ? '100+' : String(count);

  if (count < 2) {
    return {
      id: 'commit-activity',
      severity: SEVERITY.RED,
      message: `Only ${count} commit(s) on the default branch.`,
    };
  }
  if (count < 5) {
    return {
      id: 'commit-activity',
      severity: SEVERITY.YELLOW,
      message: `Only ${count} commits on the default branch.`,
    };
  }
  return {
    id: 'commit-activity',
    severity: SEVERITY.INFO,
    message: `${label} commits found on the default branch.`,
  };
}

export function checkOwnerType(ownerData) {
  const isOrg = ownerData.type === 'Organization';
  return {
    id: 'owner-type',
    severity: SEVERITY.INFO,
    message: `Owner "${ownerData.login}" is ${isOrg ? 'an Organization' : 'an individual User account'}.`,
  };
}

export function checkOwnerAccountAge(ownerData) {
  const createdAt = new Date(ownerData.created_at);
  const ageDays = Math.floor((Date.now() - createdAt.getTime()) / MS_PER_DAY);

  if (ageDays < 30) {
    return {
      id: 'owner-account-age',
      severity: SEVERITY.YELLOW,
      message: `Owner account "${ownerData.login}" is only ${ageDays} day(s) old (created ${createdAt.toDateString()}).`,
    };
  }
  return {
    id: 'owner-account-age',
    severity: SEVERITY.INFO,
    message: `Owner account "${ownerData.login}" was created ${createdAt.toDateString()} (${ageDays} days ago).`,
  };
}
