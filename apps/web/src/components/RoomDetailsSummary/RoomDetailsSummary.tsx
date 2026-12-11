import { Banknote, CalendarDays, Clock, MapPin, Users } from 'lucide-react';
import { isHttpsUrl } from '@futmeet/shared/schemas';
import type { RoomDetails } from '../../types';
import { formatCost, formatDate, formatReais } from '../../utils/formatDetails';
import styles from './RoomDetailsSummary.module.css';

export interface RoomDetailsSummaryProps {
  details: RoomDetails;
  /** Drop the card chrome when a parent card already draws it. */
  embedded?: boolean;
  /** Leave out the vagas line when the vagas are shown somewhere else. */
  hideMaxPlayers?: boolean;
  /** One quiet line of text separated by dots, without icons. */
  inline?: boolean;
}

export const hasRoomDetails = (details: RoomDetails): boolean =>
  Object.values(details).some((value) => value !== null);

/** Read-only match details. Empty fields are not rendered, and no details renders nothing. */
export const RoomDetailsSummary = ({
  details,
  embedded = false,
  hideMaxPlayers = false,
  inline = false,
}: RoomDetailsSummaryProps) => {
  if (!hasRoomDetails({ ...details, maxPlayers: hideMaxPlayers ? null : details.maxPlayers })) {
    return null;
  }

  const { date, time, placeName, mapUrl, costPerPlayerCents } = details;
  const maxPlayers = hideMaxPlayers ? null : details.maxPlayers;
  const when = [date ? formatDate(date) : null, time].filter(Boolean).join(' às ');

  return (
    <section
      className={styles.summary}
      aria-label="Detalhes da partida"
      data-embedded={embedded ? 'true' : 'false'}
    >
      <ul className={styles.list} data-inline={inline ? 'true' : 'false'}>
        {when && (
          <li className={styles.item}>
            {!inline &&
              (time && !date ? (
                <Clock size={18} className={styles.icon} aria-hidden="true" />
              ) : (
                <CalendarDays size={18} className={styles.icon} aria-hidden="true" />
              ))}
            <span>{when}</span>
          </li>
        )}
        {(placeName || mapUrl) && (
          <li className={styles.item}>
            {!inline && <MapPin size={18} className={styles.icon} aria-hidden="true" />}
            <span className={styles.place}>
              {placeName && <span>{placeName}</span>}
              {mapUrl && !isHttpsUrl(mapUrl) && <span>{mapUrl}</span>}
              {mapUrl && isHttpsUrl(mapUrl) && (
                <a
                  href={mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.link}
                  aria-label={placeName ? `Abrir ${placeName} no mapa` : 'Abrir o local no mapa'}
                >
                  Ver no mapa
                </a>
              )}
            </span>
          </li>
        )}
        {maxPlayers !== null && (
          <li className={styles.item}>
            {!inline && <Users size={18} className={styles.icon} aria-hidden="true" />}
            <span>{maxPlayers} vagas</span>
          </li>
        )}
        {costPerPlayerCents !== null && (
          <li className={styles.item}>
            {!inline && <Banknote size={18} className={styles.icon} aria-hidden="true" />}
            <span>{inline ? formatReais(costPerPlayerCents) : formatCost(costPerPlayerCents)}</span>
          </li>
        )}
      </ul>
    </section>
  );
};
