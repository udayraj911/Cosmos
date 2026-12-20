import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { cosmosSystems, studioWorkspaces, userConsents, userProgress, users } from './schema.ts';

export class AuthorizationError extends Error {
  readonly status = 403;
  readonly code = 'FORBIDDEN';

  constructor(message = 'You do not have permission to modify this resource.') {
    super(message);
    this.name = 'AuthorizationError';
  }
}

export class NotFoundError extends Error {
  readonly status = 404;
  readonly code = 'NOT_FOUND';

  constructor(message = 'The requested resource was not found.') {
    super(message);
    this.name = 'NotFoundError';
  }
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string,
  photoUrl?: string,
) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || 'Commander Cadet',
        photoUrl: photoUrl || '',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          ...(displayName ? { displayName } : {}),
          ...(photoUrl ? { photoUrl } : {}),
          updatedAt: new Date(),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to synchronize user profile.', { cause: error });
  }
}

export async function updateUserCadetBio(
  uid: string,
  bio: { division?: string; sector?: string; quote?: string; displayName?: string },
) {
  try {
    const result = await db
      .update(users)
      .set({
        ...(bio.division !== undefined ? { division: bio.division } : {}),
        ...(bio.sector !== undefined ? { sector: bio.sector } : {}),
        ...(bio.quote !== undefined ? { quote: bio.quote } : {}),
        ...(bio.displayName !== undefined ? { displayName: bio.displayName } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.uid, uid))
      .returning();
    return result[0] ?? null;
  } catch (error) {
    console.error('Database user update failed:', error);
    throw new Error('Failed to update user profile.', { cause: error });
  }
}

export async function saveUserCosmos(
  uid: string,
  systemId: string,
  title: string,
  pagesData: string,
) {
  try {
    const result = await db
      .insert(cosmosSystems)
      .values({
        systemId,
        userId: uid,
        title: title.slice(0, 120),
        pagesData,
      })
      .onConflictDoUpdate({
        target: cosmosSystems.systemId,
        set: {
          title: title.slice(0, 120),
          pagesData,
          updatedAt: new Date(),
        },
        setWhere: eq(cosmosSystems.userId, uid),
      })
      .returning();

    if (!result[0]) {
      throw new AuthorizationError('Not authorized to overwrite this cosmos system.');
    }
    return result[0];
  } catch (error) {
    if (error instanceof AuthorizationError) {
      throw error;
    }
    console.error('Database save cosmos failed:', error);
    throw new Error('Failed to save cosmos system.', { cause: error });
  }
}

export async function getUserCosmoses(uid: string) {
  try {
    return await db
      .select()
      .from(cosmosSystems)
      .where(eq(cosmosSystems.userId, uid))
      .orderBy(desc(cosmosSystems.updatedAt));
  } catch (error) {
    console.error('Database get cosmoses failed:', error);
    throw new Error('Failed to retrieve cosmos systems.', { cause: error });
  }
}

export async function deleteUserCosmos(uid: string, systemId: string) {
  try {
    const existing = await db
      .select({ userId: cosmosSystems.userId })
      .from(cosmosSystems)
      .where(eq(cosmosSystems.systemId, systemId))
      .limit(1);

    if (!existing[0]) {
      throw new NotFoundError('Cosmos system not found.');
    }
    if (existing[0].userId !== uid) {
      throw new AuthorizationError('Not authorized to delete this cosmos system.');
    }

    await db
      .delete(cosmosSystems)
      .where(and(eq(cosmosSystems.systemId, systemId), eq(cosmosSystems.userId, uid)));
    return { success: true };
  } catch (error) {
    if (error instanceof AuthorizationError || error instanceof NotFoundError) {
      throw error;
    }
    console.error('Database delete cosmos failed:', error);
    throw new Error('Failed to delete cosmos system.', { cause: error });
  }
}

export async function saveOrUpdateUserProgress(
  uid: string,
  highScore: number,
  completedMissions?: string[],
) {
  try {
    const result = await db
      .insert(userProgress)
      .values({
        userId: uid,
        highScore,
        completedMissions: completedMissions ? JSON.stringify(completedMissions) : '[]',
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: userProgress.userId,
        set: {
          highScore,
          ...(completedMissions ? { completedMissions: JSON.stringify(completedMissions) } : {}),
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database save progress failed:', error);
    throw new Error('Failed to persist user progress.', { cause: error });
  }
}

export async function getUserProgressByUid(uid: string) {
  try {
    const result = await db.select().from(userProgress).where(eq(userProgress.userId, uid));
    return result[0] || null;
  } catch (error) {
    console.error('Database get progress failed:', error);
    throw new Error('Failed to retrieve user progress.', { cause: error });
  }
}

export async function recordUserConsents(
  uid: string,
  entries: Array<{ documentType: 'privacy_policy' | 'terms_and_conditions'; documentVersion: string; source?: string }>,
) {
  if (entries.length === 0) return [];
  try {
    const inserted = await db
      .insert(userConsents)
      .values(
        entries.map((entry) => ({
          userId: uid,
          documentType: entry.documentType,
          documentVersion: entry.documentVersion.slice(0, 64),
          source: (entry.source ?? 'web_app').slice(0, 40),
          acceptedAt: new Date(),
        })),
      )
      .returning();
    return inserted;
  } catch (error) {
    console.error('Database consent insert failed:', error);
    throw new Error('Failed to record consent acceptance.', { cause: error });
  }
}

export async function getUserConsentsByUid(uid: string) {
  try {
    return await db
      .select({
        id: userConsents.id,
        documentType: userConsents.documentType,
        documentVersion: userConsents.documentVersion,
        acceptedAt: userConsents.acceptedAt,
        source: userConsents.source,
      })
      .from(userConsents)
      .where(eq(userConsents.userId, uid))
      .orderBy(desc(userConsents.acceptedAt));
  } catch (error) {
    console.error('Database get consents failed:', error);
    throw new Error('Failed to retrieve consent records.', { cause: error });
  }
}

export interface StudioWorkspaceInput {
  workspaceId: string;
  title: string;
  datasetId: string;
  compareId?: string;
  chartType: string;
  selectedVariable?: string;
  selectedUnit?: string;
  aggregation: string;
  startDate?: string;
  endDate?: string;
  normalizeComparison: boolean;
  showTrendline: boolean;
  showAnomalies: boolean;
  notes: string;
  configJson: string;
}

export async function saveUserWorkspace(uid: string, input: StudioWorkspaceInput) {
  try {
    const result = await db
      .insert(studioWorkspaces)
      .values({
        workspaceId: input.workspaceId,
        userId: uid,
        title: input.title.slice(0, 120),
        datasetId: input.datasetId.slice(0, 120),
        compareId: (input.compareId ?? '').slice(0, 120),
        chartType: input.chartType.slice(0, 32),
        selectedVariable: (input.selectedVariable ?? '').slice(0, 80),
        selectedUnit: (input.selectedUnit ?? '').slice(0, 64),
        aggregation: input.aggregation.slice(0, 32),
        startDate: (input.startDate ?? '').slice(0, 32),
        endDate: (input.endDate ?? '').slice(0, 32),
        normalizeComparison: input.normalizeComparison ? 1 : 0,
        showTrendline: input.showTrendline ? 1 : 0,
        showAnomalies: input.showAnomalies ? 1 : 0,
        notes: input.notes.slice(0, 4000),
        configJson: input.configJson,
      })
      .onConflictDoUpdate({
        target: studioWorkspaces.workspaceId,
        set: {
          title: input.title.slice(0, 120),
          datasetId: input.datasetId.slice(0, 120),
          compareId: (input.compareId ?? '').slice(0, 120),
          chartType: input.chartType.slice(0, 32),
          selectedVariable: (input.selectedVariable ?? '').slice(0, 80),
          selectedUnit: (input.selectedUnit ?? '').slice(0, 64),
          aggregation: input.aggregation.slice(0, 32),
          startDate: (input.startDate ?? '').slice(0, 32),
          endDate: (input.endDate ?? '').slice(0, 32),
          normalizeComparison: input.normalizeComparison ? 1 : 0,
          showTrendline: input.showTrendline ? 1 : 0,
          showAnomalies: input.showAnomalies ? 1 : 0,
          notes: input.notes.slice(0, 4000),
          configJson: input.configJson,
          updatedAt: new Date(),
        },
        setWhere: eq(studioWorkspaces.userId, uid),
      })
      .returning();

    if (!result[0]) {
      throw new AuthorizationError('Not authorized to overwrite this Data Studio workspace.');
    }
    return result[0];
  } catch (error) {
    if (error instanceof AuthorizationError) {
      throw error;
    }
    console.error('Database save studio workspace failed:', error);
    throw new Error('Failed to save Data Studio workspace.', { cause: error });
  }
}

export async function getUserWorkspaces(uid: string) {
  try {
    return await db
      .select()
      .from(studioWorkspaces)
      .where(eq(studioWorkspaces.userId, uid))
      .orderBy(desc(studioWorkspaces.updatedAt));
  } catch (error) {
    console.error('Database get studio workspaces failed:', error);
    throw new Error('Failed to load Data Studio workspaces.', { cause: error });
  }
}

export async function deleteUserWorkspace(uid: string, workspaceId: string) {
  try {
    const existing = await db
      .select({ userId: studioWorkspaces.userId })
      .from(studioWorkspaces)
      .where(eq(studioWorkspaces.workspaceId, workspaceId))
      .limit(1);

    if (!existing[0]) {
      throw new NotFoundError('Data Studio workspace not found.');
    }
    if (existing[0].userId !== uid) {
      throw new AuthorizationError('Not authorized to delete this Data Studio workspace.');
    }

    await db
      .delete(studioWorkspaces)
      .where(and(eq(studioWorkspaces.workspaceId, workspaceId), eq(studioWorkspaces.userId, uid)));
    return { success: true };
  } catch (error) {
    if (error instanceof AuthorizationError || error instanceof NotFoundError) {
      throw error;
    }
    console.error('Database delete studio workspace failed:', error);
    throw new Error('Failed to delete Data Studio workspace.', { cause: error });
  }
}

export async function exportUserData(uid: string) {
  try {
    const [profileRows, systems, workspaces, progressRows, consents] = await Promise.all([
      db
        .select({
          uid: users.uid,
          email: users.email,
          displayName: users.displayName,
          photoUrl: users.photoUrl,
          division: users.division,
          sector: users.sector,
          quote: users.quote,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        })
        .from(users)
        .where(eq(users.uid, uid))
        .limit(1),
      db
        .select({
          systemId: cosmosSystems.systemId,
          title: cosmosSystems.title,
          pagesData: cosmosSystems.pagesData,
          createdAt: cosmosSystems.createdAt,
          updatedAt: cosmosSystems.updatedAt,
        })
        .from(cosmosSystems)
        .where(eq(cosmosSystems.userId, uid))
        .orderBy(desc(cosmosSystems.updatedAt)),
      db
        .select({
          workspaceId: studioWorkspaces.workspaceId,
          title: studioWorkspaces.title,
          datasetId: studioWorkspaces.datasetId,
          compareId: studioWorkspaces.compareId,
          chartType: studioWorkspaces.chartType,
          selectedVariable: studioWorkspaces.selectedVariable,
          selectedUnit: studioWorkspaces.selectedUnit,
          aggregation: studioWorkspaces.aggregation,
          startDate: studioWorkspaces.startDate,
          endDate: studioWorkspaces.endDate,
          notes: studioWorkspaces.notes,
          createdAt: studioWorkspaces.createdAt,
          updatedAt: studioWorkspaces.updatedAt,
        })
        .from(studioWorkspaces)
        .where(eq(studioWorkspaces.userId, uid))
        .orderBy(desc(studioWorkspaces.updatedAt)),
      db
        .select({
          highScore: userProgress.highScore,
          completedMissions: userProgress.completedMissions,
          updatedAt: userProgress.updatedAt,
        })
        .from(userProgress)
        .where(eq(userProgress.userId, uid))
        .limit(1),
      db
        .select({
          documentType: userConsents.documentType,
          documentVersion: userConsents.documentVersion,
          acceptedAt: userConsents.acceptedAt,
          source: userConsents.source,
        })
        .from(userConsents)
        .where(eq(userConsents.userId, uid))
        .orderBy(desc(userConsents.acceptedAt)),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      profile: profileRows[0] ?? null,
      cosmosSystems: systems,
      studioWorkspaces: workspaces,
      progress: progressRows[0] ?? null,
      consents,
    };
  } catch (error) {
    console.error('Database user data export failed:', error);
    throw new Error('Failed to export user data.', { cause: error });
  }
}

export async function deleteUserAccount(uid: string) {
  try {
    return await db.transaction(async (tx) => {
      const deletedConsents = await tx
        .delete(userConsents)
        .where(eq(userConsents.userId, uid))
        .returning({ id: userConsents.id });
      const deletedProgress = await tx
        .delete(userProgress)
        .where(eq(userProgress.userId, uid))
        .returning({ id: userProgress.id });
      const deletedWorkspaces = await tx
        .delete(studioWorkspaces)
        .where(eq(studioWorkspaces.userId, uid))
        .returning({ id: studioWorkspaces.id });
      const deletedSystems = await tx
        .delete(cosmosSystems)
        .where(eq(cosmosSystems.userId, uid))
        .returning({ id: cosmosSystems.id });
      const deletedUsers = await tx
        .delete(users)
        .where(eq(users.uid, uid))
        .returning({ id: users.id });

      return {
        success: true,
        deletedCounts: {
          consents: deletedConsents.length,
          progress: deletedProgress.length,
          studioWorkspaces: deletedWorkspaces.length,
          cosmosSystems: deletedSystems.length,
          profile: deletedUsers.length,
        },
      };
    });
  } catch (error) {
    console.error('Database account deletion failed:', error);
    throw new Error('Failed to delete user account data.', { cause: error });
  }
}
