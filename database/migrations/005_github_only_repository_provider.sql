DELETE FROM connected_repositories WHERE provider = 'gitlab';
ALTER TABLE connected_repositories DROP CONSTRAINT IF EXISTS connected_repositories_provider_check;
ALTER TABLE connected_repositories ADD CONSTRAINT connected_repositories_provider_check CHECK (provider = 'github');
