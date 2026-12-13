alter table love.site_settings alter column timezone set default 'Europe/Berlin';
update love.site_settings set timezone = 'Europe/Berlin' where id=1 and updated_by is null;
