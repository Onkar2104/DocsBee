export function templateVersionBadge(language, version) {
  if (typeof language !== 'string' || !language.trim() || !Number.isInteger(version) || version < 1) return null
  return language.toLowerCase() + ' · v' + version
}

export function publishedVersionBadge(response) {
  const published = response.items?.find(version => version.published_at)
  if (!published) return null
  const language = published.language_code
  return templateVersionBadge(language, response.latest_usable_versions?.[language] ?? published.version_number)
}
