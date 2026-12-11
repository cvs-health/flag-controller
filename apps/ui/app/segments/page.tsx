// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

'use client';
import { Add, Information } from '@carbon/icons-react';
import { Scope } from 'shared-types';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './page.module.scss';
import {
  Button,
  Link,
  Stack,
  Toggletip,
  ToggletipActions,
  ToggletipButton,
  ToggletipContent,
} from '../../components/Carbon';
import { CreateSegmentModal } from '../../features/CreateSegmentModal/CreateSegmentModal';
import { SegmentsTable } from '../../features/SegmentsTable/SegmentsTable';
import { Switcher } from '../../components/Switcher/Switcher';

const segmentsSwitches = {
  [Scope.Me]: 'My segments',
  [Scope.All]: 'All segments',
} as const;
const switchSublabel = {
  [Scope.Me]: "Segments from your teams' applications",
  [Scope.All]: "Segments across the organization's applications",
};

function Segments() {
  const { t } = useTranslation();
  const searchParams = useSearchParams();
  const scope = searchParams.get('scope') === Scope.All ? Scope.All : Scope.Me;
  const router = useRouter();
  const [showCreateSegmentModal, setShowCreateSegmentModal] = useState(false);
  const segmentsDocumentationUrl = t(($) => $.ui.segmentsDocumentationUrl);

  function toggleCreateSegmentModal() {
    setShowCreateSegmentModal(!showCreateSegmentModal);
  }

  function handleCreateSegmentSuccess(applicationName: string, segmentKey: string) {
    router.push(`/applications/${applicationName}/segments/${segmentKey}`);
  }

  return (
    <Stack className={styles.root} gap={6}>
      <Stack orientation="horizontal" gap={3} className={styles.heading}>
        <h1>Segments</h1>
        <Toggletip align="bottom">
          <ToggletipButton label="What is a segment?">
            <Information size={16} />
          </ToggletipButton>
          <ToggletipContent>
            <p>
              A segment is a reusable group of users or contexts, defined by shared attributes or an explicit list, that
              you can target in feature flag rules.
            </p>
            {segmentsDocumentationUrl ? (
              <ToggletipActions>
                <Link
                  href={segmentsDocumentationUrl}
                  target="_blank"
                  aria-label="Learn more about segments (opens in a new tab)"
                >
                  Learn more
                </Link>
              </ToggletipActions>
            ) : null}
          </ToggletipContent>
        </Toggletip>
      </Stack>
      <Switcher className={styles.switcher} parameter="scope" selected={scope} switches={segmentsSwitches} />
      <p className={styles.sublabel}>{switchSublabel[scope]}</p>
      <div>
        {showCreateSegmentModal && (
          <CreateSegmentModal onClose={toggleCreateSegmentModal} open onSuccess={handleCreateSegmentSuccess} />
        )}
        <SegmentsTable>
          <Button type="button" renderIcon={Add} onClick={toggleCreateSegmentModal}>
            Create segment
          </Button>
        </SegmentsTable>
      </div>
    </Stack>
  );
}

export default Segments;
